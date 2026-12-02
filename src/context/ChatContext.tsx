import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '../config';
import { ChatChannel, ChatMessage, ChatUser, ChatReaction, UserPresenceStatus, TypingUser, TypingEventPayload } from '../types/chat';
import { ChatService } from '../services/chatService';
import { useAuth } from '../hooks/useAuth';
import { usePlatform } from '../hooks/usePlatform';
import { useDigitalTwin } from './DigitalTwinContext';
import { toast } from 'sonner';
import { ChatNotificationToast } from '../components/Apps/Chat/ChatNotificationToast';
import { playChatNotificationSound } from '../lib/audioNotification';

interface ChatContextType {
  channels: ChatChannel[];
  activeChannel: ChatChannel | null;
  setActiveChannel: (channel: ChatChannel | null) => void;
  setActiveChannelById: (channelId: string) => void;
  messages: ChatMessage[];
  threadParentMessage: ChatMessage | null;
  threadReplies: ChatMessage[];
  openThread: (message: ChatMessage | null) => void;
  users: ChatUser[];
  userPresence: Record<string, ChatUser>;
  typingUsers: string[]; // for active channel (backward-compatible names)
  typingByChannel: Record<string, TypingUser[]>;
  getTypingUsers: (channelId: string, parentMessageId?: string) => TypingUser[];
  unreadTotal: number;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sendMessage: (content: string, attachments?: any[], parentMessageId?: string) => Promise<void>;
  sendMessageToChannel: (channelId: string, content: string, attachments?: any[]) => Promise<ChatMessage | null>;
  editMessage: (messageId: string, content: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  toggleReaction: (messageId: string, emoji: string) => Promise<void>;
  togglePin: (messageId: string) => Promise<void>;
  createChannel: (params: { name: string; description?: string; topic?: string; type: 'public' | 'private' | 'direct'; memberIds?: string[]; dmRecipient?: ChatUser }) => Promise<ChatChannel | null>;
  updateUserStatus: (presence: UserPresenceStatus, emoji?: string, text?: string) => Promise<void>;
  setTyping: (isTyping: boolean, options?: { channelId?: string; parentMessageId?: string }) => void;
  isInfoOpen: boolean;
  setIsInfoOpen: (open: boolean) => void;
  isCallingOpen: boolean;
  setIsCallingOpen: (open: boolean) => void;
  isLoading: boolean;
  isMessagesLoading: boolean;
  refreshChannels: () => Promise<void>;
}

const TYPING_HEARTBEAT_MS = 2000;
const TYPING_IDLE_STOP_MS = 3000;
const TYPING_REMOTE_STALE_MS = 5000;

const getTypingScopeKey = (channelId: string, parentMessageId?: string) =>
  parentMessageId ? `${channelId}:${parentMessageId}` : channelId;

export const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const useOptionalChat = () => useContext(ChatContext);

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const existing = useContext(ChatContext);
  if (existing) {
    return <>{children}</>;
  }
  return <ChatProviderInner>{children}</ChatProviderInner>;
};

const ChatProviderInner: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, session, loading: authLoading } = useAuth();
  const token = session?.access_token || (import.meta as any).env.VITE_DEV_TOKEN;
  const { tenant, user: platformUser } = usePlatform();
  const { presenceStatus } = useDigitalTwin();
  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [activeChannel, setActiveChannel] = useState<ChatChannel | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadParentMessage, setThreadParentMessage] = useState<ChatMessage | null>(null);
  const [threadReplies, setThreadReplies] = useState<ChatMessage[]>([]);
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [userPresence, setUserPresence] = useState<Record<string, ChatUser>>({});
  const [typingMap, setTypingMap] = useState<Record<string, Record<string, TypingUser>>>({}); // scopeKey -> { userId: TypingUser }
  const [searchQuery, setSearchQuery] = useState('');
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isCallingOpen, setIsCallingOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isMessagesLoading, setIsMessagesLoading] = useState(true);

  const socketRef = useRef<Socket | null>(null);
  const remoteTypingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const localTypingStateRef = useRef<Map<string, {
    lastEmitAt: number;
    stopTimer: ReturnType<typeof setTimeout>;
    tenantId: string;
    channelId: string;
    parentMessageId?: string;
  }>>(new Map());
  const channelsRef = useRef<ChatChannel[]>([]);
  channelsRef.current = channels;
  const usersRef = useRef<ChatUser[]>([]);
  usersRef.current = users;
  const activeChannelRef = useRef<ChatChannel | null>(null);
  activeChannelRef.current = activeChannel;
  const threadParentMessageRef = useRef<ChatMessage | null>(null);
  threadParentMessageRef.current = threadParentMessage;

  const currentUserId = user?.id || platformUser?.id || platformUser?.memberId || 'current-user';
  const currentUserIdRef = useRef(currentUserId);
  currentUserIdRef.current = currentUserId;

  const platformName = platformUser?.firstName && ((platformUser as any)?.lastName || (platformUser as any)?.familyName)
    ? `${platformUser.firstName} ${(platformUser as any).lastName || (platformUser as any).familyName}`
    : (platformUser?.name || platformUser?.firstName || (platformUser as any)?.lastName || (platformUser as any)?.familyName);

  const currentUserName = platformName || (user?.user_metadata as any)?.full_name || (user?.user_metadata as any)?.name || user?.email?.split('@')[0] || 'User';
  const currentUserAvatar = platformUser?.avatarUrl || (platformUser as any)?.avatar_url || (user?.user_metadata as any)?.avatar_url || (user?.user_metadata as any)?.picture;
  const currentUserRole = (platformUser as any)?.position?.title || platformUser?.position || platformUser?.role || (user as any)?.role || (user?.email === 'superadmin@aurora.com' ? 'Workspace Admin' : 'Team Member');

  // 1. Initial load for channels and user directory
  const loadChannelsAndUsers = useCallback(async () => {
    if (authLoading || !token || !tenant?.id) {
      if (!authLoading) setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const [fetchedChannels, fetchedUsers] = await Promise.all([
        ChatService.getChannels(token || undefined, tenant?.id),
        ChatService.getUsers(token || undefined, tenant?.id)
      ]);
      setChannels(fetchedChannels);
      setUsers(fetchedUsers);

      const pMap: Record<string, ChatUser> = {};
      fetchedUsers.forEach(u => {
        pMap[u.id] = u;
        if ((u as any).userId) pMap[(u as any).userId] = u;
        if ((u as any).memberId) pMap[(u as any).memberId] = u;
      });
      setUserPresence(pMap);

      // Default active channel to general if not selected
      if (!activeChannelRef.current && fetchedChannels.length > 0) {
        const general = fetchedChannels.find(c => c.name === 'general') || fetchedChannels[0];
        setActiveChannel(general);
      }
    } catch (err) {
      console.error('[ChatContext] Load error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [token, tenant?.id, authLoading]);

  useEffect(() => {
    loadChannelsAndUsers();
  }, [loadChannelsAndUsers]);

  // Sync global Digital Twin presence to Chat Presence and WebSockets
  useEffect(() => {
    if (!presenceStatus || !tenant?.id) return;
    
    // Update local presence map for current user
    setUserPresence(prev => ({
      ...prev,
      [currentUserId]: {
        ...(prev[currentUserId] || { id: currentUserId, name: currentUserName, presence: 'AVAILABLE' }),
        presence: presenceStatus as any
      }
    }));

    // Broadcast updated global presence to backend/tenant
    if (token) {
      ChatService.updatePresence(presenceStatus as any, undefined, undefined, token, tenant?.id).catch(() => {});
    }
  }, [presenceStatus, currentUserId, currentUserName, tenant?.id, token]);

  // 2. Load messages when active channel changes
  const loadChannelMessages = useCallback(async (channelId: string) => {
    if (!token || !tenant?.id) return;
    setIsMessagesLoading(true);
    try {
      const msgs = await ChatService.getMessages(channelId, undefined, token || undefined, tenant?.id);
      setMessages(msgs);
    } catch (err) {
      console.error('[ChatContext] Error loading messages:', err);
    } finally {
      setIsMessagesLoading(false);
    }
  }, [token, tenant?.id]);

  useEffect(() => {
    if (activeChannel?.id) {
      loadChannelMessages(activeChannel.id);
      // Reset thread when channel changes
      setThreadParentMessage(null);
      setThreadReplies([]);
      
      // Clear unread count for active channel
      setChannels(prev => prev.map(c => c.id === activeChannel.id ? { ...c, unreadCount: 0 } : c));
    }
  }, [activeChannel?.id, loadChannelMessages]);

  // 3. Load thread replies when thread opens
  useEffect(() => {
    if (activeChannel?.id && threadParentMessage?.id && token && tenant?.id) {
      ChatService.getMessages(activeChannel.id, threadParentMessage.id, token || undefined, tenant?.id)
        .then(replies => setThreadReplies(replies))
        .catch(console.error);
    } else {
      setThreadReplies([]);
    }
  }, [activeChannel?.id, threadParentMessage?.id, token, tenant?.id]);

  // 4. WebSocket setup
  useEffect(() => {
    if (authLoading || !token || !tenant?.id) return;
    const socket = io(API_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling']
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      if (tenant?.id) {
        socket.emit('join_tenant', tenant.id);
      }
      if (activeChannelRef.current?.id) {
        socket.emit('join_channel', activeChannelRef.current.id);
      }
    });

    // Real-time new message
    socket.on('chat:message', (newMsg: ChatMessage) => {
      const isFromMe = newMsg.senderId === currentUserIdRef.current;
      const isCurrentActive = activeChannelRef.current?.id === newMsg.channelId;

      // Immediately clear sender's typing indicator for this channel/thread
      const msgScopeKey = getTypingScopeKey(newMsg.channelId, newMsg.parentMessageId);
      const timerKey = `${msgScopeKey}::${newMsg.senderId}`;
      const existingTimer = remoteTypingTimersRef.current.get(timerKey);
      if (existingTimer) {
        clearTimeout(existingTimer);
        remoteTypingTimersRef.current.delete(timerKey);
      }
      setTypingMap(prev => {
        if (!prev[msgScopeKey]?.[newMsg.senderId]) return prev;
        const nextScope = { ...prev[msgScopeKey] };
        delete nextScope[newMsg.senderId];
        if (Object.keys(nextScope).length === 0) {
          const { [msgScopeKey]: _, ...rest } = prev;
          return rest;
        }
        return { ...prev, [msgScopeKey]: nextScope };
      });

      // Play sound and show toast notification if message is from another user
      if (!isFromMe) {
        playChatNotificationSound();

        // If user is not currently viewing this channel, show rich toast notification
        if (!isCurrentActive) {
          const targetChannel = channelsRef.current.find(c => c.id === newMsg.channelId);
          const channelName = targetChannel?.name || 'Chat';
          const channelType = targetChannel?.type || 'direct';
          const senderAvatar = newMsg.senderAvatar || usersRef.current.find(u => u.id === newMsg.senderId)?.avatarUrl;

          // Proactively refresh channels cache if this is a newly created conversation
          if (!targetChannel && token && tenant?.id) {
            ChatService.getChannels(token || undefined, tenant?.id)
              .then(fresh => setChannels(fresh))
              .catch(() => {});
          }

          toast.custom((t) => (
            <ChatNotificationToast
              toastId={t}
              payload={{
                messageId: newMsg.id,
                channelId: newMsg.channelId,
                channelName,
                channelType,
                senderId: newMsg.senderId,
                senderName: newMsg.senderName,
                senderAvatar,
                senderRole: newMsg.senderRole,
                content: newMsg.content,
                hasAttachments: newMsg.attachments && newMsg.attachments.length > 0
              }}
              onOpenChannel={(cId) => {
                setActiveChannelById(cId);
              }}
              onMarkRead={(cId) => {
                setChannels(prev => prev.map(c => c.id === cId ? { ...c, unreadCount: 0 } : c));
              }}
            />
          ), { duration: 6000 });
        }
      }

      // Check if message belongs to active channel
      if (activeChannelRef.current && newMsg.channelId === activeChannelRef.current.id) {
        if (newMsg.parentMessageId) {
          // Thread reply
          setThreadReplies(prev => [...prev.filter(m => m.id !== newMsg.id), newMsg]);
          setMessages(prev => prev.map(m => m.id === newMsg.parentMessageId ? {
            ...m,
            threadCount: (m.threadCount || 0) + 1,
            lastReplyAt: newMsg.createdAt
          } : m));
        } else {
          // Main channel message
          setMessages(prev => [...prev.filter(m => m.id !== newMsg.id), newMsg]);
        }
      } else {
        // Increment unread count for other channel
        setChannels(prev => prev.map(c => c.id === newMsg.channelId ? {
          ...c,
          unreadCount: (c.unreadCount || 0) + 1,
          lastMessage: {
            id: newMsg.id,
            senderName: newMsg.senderName,
            content: newMsg.content,
            createdAt: newMsg.createdAt
          }
        } : c));
      }
    });

    // Message reactions
    socket.on('chat:reaction_updated', (data: { messageId: string; channelId: string; reactions: ChatReaction[] }) => {
      setMessages(prev => prev.map(m => m.id === data.messageId ? { ...m, reactions: data.reactions } : m));
      setThreadReplies(prev => prev.map(m => m.id === data.messageId ? { ...m, reactions: data.reactions } : m));
      if (threadParentMessageRef.current?.id === data.messageId) {
        setThreadParentMessage(prev => prev ? { ...prev, reactions: data.reactions } : null);
      }
    });

    // Message updated (edited / pinned)
    socket.on('chat:message_updated', (updatedMsg: ChatMessage) => {
      setMessages(prev => prev.map(m => m.id === updatedMsg.id ? updatedMsg : m));
      setThreadReplies(prev => prev.map(m => m.id === updatedMsg.id ? updatedMsg : m));
      if (threadParentMessageRef.current?.id === updatedMsg.id) {
        setThreadParentMessage(updatedMsg);
      }
    });

    // Message deleted
    socket.on('chat:message_deleted', (data: { messageId: string; channelId: string }) => {
      setMessages(prev => prev.filter(m => m.id !== data.messageId));
      setThreadReplies(prev => prev.filter(m => m.id !== data.messageId));
      if (threadParentMessageRef.current?.id === data.messageId) {
        setThreadParentMessage(null);
      }
    });

    // Channel created
    socket.on('chat:channel_created', (newChan: ChatChannel) => {
      setChannels(prev => {
        if (prev.some(c => c.id === newChan.id)) return prev;
        return [...prev, newChan];
      });
    });

    // User typing (channel & thread scoped, with receiver-side stale TTL fallback)
    socket.on('chat:user_typing', (data: TypingEventPayload) => {
      if (!data?.channelId || !data?.userId) return;
      if (data.userId === currentUserIdRef.current) return;

      const scopeKey = getTypingScopeKey(data.channelId, data.parentMessageId);
      const timerKey = `${scopeKey}::${data.userId}`;
      const existingTimer = remoteTypingTimersRef.current.get(timerKey);
      if (existingTimer) {
        clearTimeout(existingTimer);
        remoteTypingTimersRef.current.delete(timerKey);
      }

      if (data.isTyping) {
        const matchedUser = usersRef.current.find(u => u.id === data.userId);
        const resolvedAvatar = data.avatarUrl || matchedUser?.avatarUrl;

        setTypingMap(prev => ({
          ...prev,
          [scopeKey]: {
            ...(prev[scopeKey] || {}),
            [data.userId]: {
              userId: data.userId,
              userName: data.userName || matchedUser?.name || 'Team Member',
              avatarUrl: resolvedAvatar,
              startedAt: Date.now()
            }
          }
        }));

        const staleTimer = setTimeout(() => {
          remoteTypingTimersRef.current.delete(timerKey);
          setTypingMap(prev => {
            if (!prev[scopeKey]?.[data.userId]) return prev;
            const nextScope = { ...prev[scopeKey] };
            delete nextScope[data.userId];
            if (Object.keys(nextScope).length === 0) {
              const { [scopeKey]: _, ...rest } = prev;
              return rest;
            }
            return { ...prev, [scopeKey]: nextScope };
          });
        }, TYPING_REMOTE_STALE_MS);

        remoteTypingTimersRef.current.set(timerKey, staleTimer);
      } else {
        setTypingMap(prev => {
          if (!prev[scopeKey]?.[data.userId]) return prev;
          const nextScope = { ...prev[scopeKey] };
          delete nextScope[data.userId];
          if (Object.keys(nextScope).length === 0) {
            const { [scopeKey]: _, ...rest } = prev;
            return rest;
          }
          return { ...prev, [scopeKey]: nextScope };
        });
      }
    });

    // Clear stale typing indicators on socket disconnect
    socket.on('disconnect', () => {
      remoteTypingTimersRef.current.forEach(t => clearTimeout(t));
      remoteTypingTimersRef.current.clear();
      setTypingMap({});
    });

    // Presence update
    socket.on('chat:presence_updated', (data: { userId: string; status: any; statusEmoji?: string; statusText?: string }) => {
      setUserPresence(prev => {
        const existing = prev[data.userId] || Object.values(prev).find(u => (u as any).userId === data.userId || u.id === data.userId || (u as any).memberId === data.userId);
        const updated: ChatUser = {
          ...(existing || { id: data.userId, name: 'User', presence: data.status }),
          presence: data.status,
          status: {
            emoji: data.statusEmoji,
            text: data.statusText
          }
        };
        const next = { ...prev, [data.userId]: updated };
        if ((updated as any).userId) next[(updated as any).userId] = updated;
        if ((updated as any).memberId) next[(updated as any).memberId] = updated;
        return next;
      });
    });

    return () => {
      // Clear all remote typing timers
      remoteTypingTimersRef.current.forEach(t => clearTimeout(t));
      remoteTypingTimersRef.current.clear();

      // Emit stop for any active local typing scopes before disconnecting
      localTypingStateRef.current.forEach((state) => {
        clearTimeout(state.stopTimer);
        if (socket.connected) {
          socket.emit('chat:typing', {
            tenantId: state.tenantId,
            channelId: state.channelId,
            parentMessageId: state.parentMessageId,
            userId: currentUserIdRef.current,
            userName: currentUserName,
            avatarUrl: currentUserAvatar,
            isTyping: false
          });
        }
      });
      localTypingStateRef.current.clear();

      socket.removeAllListeners();
      if (socket.connected) {
        socket.disconnect();
      } else {
        socket.once('connect', () => {
          socket.disconnect();
        });
        socket.once('connect_error', () => {
          socket.disconnect();
        });
      }
      socketRef.current = null;
    };
  }, [token, tenant?.id, user?.id, authLoading]);

  // Join active channel room over existing WebSocket connection
  useEffect(() => {
    if (socketRef.current?.connected && activeChannel?.id) {
      socketRef.current.emit('join_channel', activeChannel.id);
    }
  }, [activeChannel?.id]);

  // Set active channel by id
  const setActiveChannelById = useCallback(async (channelId: string) => {
    const found = channelsRef.current.find(c => c.id === channelId);
    if (found) {
      setActiveChannel(found);
      return;
    }
    // Channel might be brand new and not yet in memory
    if (token && tenant?.id) {
      try {
        const freshChannels = await ChatService.getChannels(token || undefined, tenant?.id);
        setChannels(freshChannels);
        const match = freshChannels.find(c => c.id === channelId);
        if (match) {
          setActiveChannel(match);
        }
      } catch (err) {
        console.error('[ChatContext] Error fetching fresh channels for id:', err);
      }
    }
  }, [token, tenant?.id]);

  // Open thread
  const openThread = useCallback((msg: ChatMessage | null) => {
    setThreadParentMessage(msg);
  }, []);

  // Send message
  const sendMessage = useCallback(async (content: string, attachments: any[] = [], parentMessageId?: string) => {
    if (!activeChannel) return;

    // Optimistic message
    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      channelId: activeChannel.id,
      senderId: currentUserId,
      senderName: currentUserName,
      senderRole: currentUserRole,
      senderAvatar: currentUserAvatar,
      content,
      attachments,
      parentMessageId,
      reactions: [],
      createdAt: new Date().toISOString()
    };

    if (parentMessageId) {
      setThreadReplies(prev => [...prev, optimisticMsg]);
      setMessages(prev => prev.map(m => m.id === parentMessageId ? {
        ...m,
        threadCount: (m.threadCount || 0) + 1,
        lastReplyAt: optimisticMsg.createdAt
      } : m));
    } else {
      setMessages(prev => [...prev, optimisticMsg]);
    }

    try {
      const realMsg = await ChatService.sendMessage(
        activeChannel.id,
        {
          content,
          attachments,
          parentMessageId,
          senderId: currentUserId,
          senderName: currentUserName,
          senderRole: currentUserRole,
          senderAvatar: currentUserAvatar
        },
        token || undefined,
        tenant?.id
      );

      // Replace optimistic message with server real message
      if (parentMessageId) {
        setThreadReplies(prev => prev.map(m => m.id === tempId ? realMsg : m));
      } else {
        setMessages(prev => prev.map(m => m.id === tempId ? realMsg : m));
      }
    } catch (err) {
      console.error('[ChatContext] Failed to send message:', err);
      toast.error('Failed to send message');
    }
  }, [activeChannel, currentUserId, currentUserName, currentUserRole, currentUserAvatar, token, tenant?.id]);

  // Send message to any specific channel (used by docked chat heads)
  const sendMessageToChannel = useCallback(async (channelId: string, content: string, attachments: any[] = []): Promise<ChatMessage | null> => {
    try {
      const realMsg = await ChatService.sendMessage(
        channelId,
        {
          content,
          attachments,
          senderId: currentUserId,
          senderName: currentUserName,
          senderRole: currentUserRole,
          senderAvatar: currentUserAvatar
        },
        token || undefined,
        tenant?.id
      );
      if (activeChannelRef.current?.id === channelId) {
        setMessages(prev => [...prev.filter(m => m.id !== realMsg.id), realMsg]);
      }
      setChannels(prev => prev.map(c => c.id === channelId ? {
        ...c,
        lastMessage: {
          id: realMsg.id,
          senderName: realMsg.senderName,
          content: realMsg.content,
          createdAt: realMsg.createdAt
        }
      } : c));
      return realMsg;
    } catch (err) {
      console.error('[ChatContext] Failed to send message to channel:', err);
      toast.error('Failed to send message');
      return null;
    }
  }, [currentUserId, currentUserName, currentUserRole, currentUserAvatar, token, tenant?.id]);

  // Edit message
  const editMessage = useCallback(async (messageId: string, content: string) => {
    setMessages(prev => prev.map(m => m.id === messageId ? { ...m, content, isEdited: true } : m));
    setThreadReplies(prev => prev.map(m => m.id === messageId ? { ...m, content, isEdited: true } : m));
    await ChatService.editMessage(messageId, content, token || undefined, tenant?.id);
  }, [token, tenant?.id]);

  // Delete message
  const deleteMessage = useCallback(async (messageId: string) => {
    setMessages(prev => prev.filter(m => m.id !== messageId));
    setThreadReplies(prev => prev.filter(m => m.id !== messageId));
    if (threadParentMessage?.id === messageId) {
      setThreadParentMessage(null);
    }
    await ChatService.deleteMessage(messageId, token || undefined, tenant?.id);
    toast.success('Message deleted');
  }, [threadParentMessage?.id, token, tenant?.id]);

  // Toggle reaction
  const toggleReaction = useCallback(async (messageId: string, emoji: string) => {
    // Optimistic reaction update
    const updateMsgReactions = (m: ChatMessage) => {
      if (m.id !== messageId) return m;
      const reactions = [...(m.reactions || [])];
      const existing = reactions.find(r => r.emoji === emoji);
      if (existing) {
        if (existing.userIds.includes(currentUserId)) {
          existing.userIds = existing.userIds.filter(id => id !== currentUserId);
          existing.count = existing.userIds.length;
        } else {
          existing.userIds.push(currentUserId);
          existing.count = existing.userIds.length;
        }
      } else {
        reactions.push({ emoji, count: 1, userIds: [currentUserId] });
      }
      return { ...m, reactions: reactions.filter(r => r.count > 0) };
    };

    setMessages(prev => prev.map(updateMsgReactions));
    setThreadReplies(prev => prev.map(updateMsgReactions));
    if (threadParentMessage?.id === messageId) {
      setThreadParentMessage(prev => prev ? updateMsgReactions(prev) : null);
    }

    await ChatService.toggleReaction(messageId, emoji, currentUserId, token || undefined, tenant?.id);
  }, [currentUserId, threadParentMessage?.id, token, tenant?.id]);

  // Toggle pin
  const togglePin = useCallback(async (messageId: string) => {
    const target = messages.find(m => m.id === messageId);
    const newPinned = !target?.isPinned;

    setMessages(prev => prev.map(m => m.id === messageId ? {
      ...m,
      isPinned: newPinned,
      pinnedBy: newPinned ? currentUserName : undefined,
      pinnedAt: newPinned ? new Date().toISOString() : undefined
    } : m));

    await ChatService.togglePin(messageId, token || undefined, tenant?.id);
    toast.success(newPinned ? 'Message pinned to channel' : 'Message unpinned');
  }, [messages, currentUserName, token, tenant?.id]);

  // Create channel / DM
  const createChannel = useCallback(async (params: {
    name: string;
    description?: string;
    topic?: string;
    type: 'public' | 'private' | 'direct';
    memberIds?: string[];
    dmRecipient?: ChatUser;
  }) => {
    try {
      const created = await ChatService.createChannel(params, token || undefined, tenant?.id);
      setChannels(prev => [...prev, created]);
      setActiveChannel(created);
      toast.success(params.type === 'direct' ? 'Direct message started' : `Channel #${created.name} created!`);
      return created;
    } catch (err) {
      toast.error('Failed to create channel');
      return null;
    }
  }, [token, tenant?.id]);

  // User presence & status
  const updateUserStatus = useCallback(async (presence: 'online' | 'busy' | 'away' | 'offline', emoji?: string, text?: string) => {
    await ChatService.updatePresence(presence, emoji, text, token || undefined, tenant?.id);
    toast.success('Status updated');
  }, [token, tenant?.id]);

  // Throttled typing indicator emitter (supports channel & thread scoping)
  const setTyping = useCallback((isTyping: boolean, options?: { channelId?: string; parentMessageId?: string }) => {
    const targetChannelId = options?.channelId || activeChannelRef.current?.id;
    const parentMessageId = options?.parentMessageId;
    if (!socketRef.current || !targetChannelId || !tenant?.id) return;

    const scopeKey = getTypingScopeKey(targetChannelId, parentMessageId);
    const existing = localTypingStateRef.current.get(scopeKey);

    const emitTyping = (typing: boolean) => {
      socketRef.current?.emit('chat:typing', {
        tenantId: tenant.id,
        channelId: targetChannelId,
        parentMessageId,
        userId: currentUserId,
        userName: currentUserName,
        avatarUrl: currentUserAvatar,
        isTyping: typing
      });
    };

    if (isTyping) {
      const now = Date.now();
      const shouldEmitNow = !existing || (now - existing.lastEmitAt) >= TYPING_HEARTBEAT_MS;

      if (existing) {
        clearTimeout(existing.stopTimer);
      }

      if (shouldEmitNow) {
        emitTyping(true);
      }

      const stopTimer = setTimeout(() => {
        localTypingStateRef.current.delete(scopeKey);
        emitTyping(false);
      }, TYPING_IDLE_STOP_MS);

      localTypingStateRef.current.set(scopeKey, {
        lastEmitAt: shouldEmitNow ? now : (existing?.lastEmitAt ?? now),
        stopTimer,
        tenantId: tenant.id,
        channelId: targetChannelId,
        parentMessageId
      });
    } else {
      if (existing) {
        clearTimeout(existing.stopTimer);
        localTypingStateRef.current.delete(scopeKey);
        emitTyping(false);
      }
    }
  }, [currentUserId, currentUserName, currentUserAvatar, tenant?.id]);

  // Helper to get typing users for any channel or thread
  const getTypingUsers = useCallback((channelId: string, parentMessageId?: string): TypingUser[] => {
    if (!channelId) return [];
    const scopeKey = getTypingScopeKey(channelId, parentMessageId);
    const map = typingMap[scopeKey];
    return map ? Object.values(map).sort((a, b) => a.startedAt - b.startedAt) : [];
  }, [typingMap]);

  // Main-channel typing users keyed by channelId (for sidebar, pills, and docked roster)
  const typingByChannel = useMemo(() => {
    const result: Record<string, TypingUser[]> = {};
    Object.entries(typingMap).forEach(([scopeKey, usersMap]) => {
      // Only include main-channel scopes (thread scopes contain ':')
      if (!scopeKey.includes(':')) {
        const list = Object.values(usersMap).sort((a, b) => a.startedAt - b.startedAt);
        if (list.length > 0) {
          result[scopeKey] = list;
        }
      }
    });
    return result;
  }, [typingMap]);

  // Active channel typing users (backward-compatible string array)
  const typingUsers = useMemo(() => {
    if (!activeChannel) return [];
    const list = typingByChannel[activeChannel.id] || [];
    return list.map(u => u.userName);
  }, [activeChannel, typingByChannel]);

  // Total unread count across all channels
  const unreadTotal = useMemo(() => {
    return channels.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  }, [channels]);

  return (
    <ChatContext.Provider
      value={{
        channels,
        activeChannel,
        setActiveChannel,
        setActiveChannelById,
        messages,
        threadParentMessage,
        threadReplies,
        openThread,
        users,
        userPresence,
        typingUsers,
        typingByChannel,
        getTypingUsers,
        unreadTotal,
        searchQuery,
        setSearchQuery,
        sendMessage,
        sendMessageToChannel,
        editMessage,
        deleteMessage,
        toggleReaction,
        togglePin,
        createChannel,
        updateUserStatus,
        setTyping,
        isInfoOpen,
        setIsInfoOpen,
        isCallingOpen,
        setIsCallingOpen,
        isLoading,
        isMessagesLoading,
        refreshChannels: loadChannelsAndUsers
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};
