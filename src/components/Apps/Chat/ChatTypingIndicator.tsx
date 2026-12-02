import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useChat } from '../../../context/ChatContext';
import { TypingUser } from '../../../types/chat';
import { cn } from '../../../lib/utils';

interface ChatTypingIndicatorProps {
  channelId: string;
  parentMessageId?: string;
  variant?: 'bar' | 'compact' | 'inline-text';
  className?: string;
  innerClassName?: string;
  isActiveRow?: boolean;
}

const TypingDots: React.FC<{ dotClassName?: string }> = ({ dotClassName }) => (
  <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <motion.span
        key={i}
        className={cn('w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400', dotClassName)}
        animate={{ y: [0, -3, 0], opacity: [0.45, 1, 0.45] }}
        transition={{
          duration: 0.9,
          repeat: Infinity,
          ease: 'easeInOut',
          delay: i * 0.16
        }}
      />
    ))}
  </span>
);

function formatTypingLabel(typingUsers: TypingUser[]): React.ReactNode {
  if (typingUsers.length === 0) return null;
  if (typingUsers.length === 1) {
    return (
      <>
        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[0].userName}</span>
        <span> is typing...</span>
      </>
    );
  }
  if (typingUsers.length === 2) {
    return (
      <>
        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[0].userName}</span>
        <span> and </span>
        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[1].userName}</span>
        <span> are typing...</span>
      </>
    );
  }
  if (typingUsers.length === 3) {
    return (
      <>
        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[0].userName}</span>
        <span>, </span>
        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[1].userName}</span>
        <span>, and </span>
        <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[2].userName}</span>
        <span> are typing...</span>
      </>
    );
  }
  const othersCount = typingUsers.length - 2;
  return (
    <>
      <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[0].userName}</span>
      <span>, </span>
      <span className="font-semibold text-zinc-700 dark:text-zinc-200">{typingUsers[1].userName}</span>
      <span>, and </span>
      <span className="font-semibold text-zinc-700 dark:text-zinc-200">{othersCount} others</span>
      <span> are typing...</span>
    </>
  );
}

function getPlainTypingTooltip(typingUsers: TypingUser[]): string {
  if (typingUsers.length === 0) return '';
  if (typingUsers.length === 1) return `${typingUsers[0].userName} is typing...`;
  if (typingUsers.length === 2) return `${typingUsers[0].userName} and ${typingUsers[1].userName} are typing...`;
  return `${typingUsers[0].userName}, ${typingUsers[1].userName}, and ${typingUsers.length - 2} other${typingUsers.length - 2 === 1 ? '' : 's'} are typing...`;
}

export const ChatTypingIndicator: React.FC<ChatTypingIndicatorProps> = ({
  channelId,
  parentMessageId,
  variant = 'bar',
  className,
  innerClassName,
  isActiveRow = false
}) => {
  const { getTypingUsers } = useChat();
  const typingUsers = getTypingUsers(channelId, parentMessageId);

  if (variant === 'compact') {
    if (typingUsers.length === 0) return null;
    return (
      <span
        title={getPlainTypingTooltip(typingUsers)}
        aria-label={getPlainTypingTooltip(typingUsers)}
        className={cn(
          'inline-flex items-center px-1.5 py-0.5 rounded-full shrink-0',
          isActiveRow
            ? 'bg-white/20'
            : 'bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/70 dark:border-indigo-800/70',
          className
        )}
      >
        <TypingDots
          dotClassName={cn(
            'w-1 h-1',
            isActiveRow ? 'bg-white dark:bg-white' : 'bg-indigo-500 dark:bg-indigo-400'
          )}
        />
      </span>
    );
  }

  if (variant === 'inline-text') {
    if (typingUsers.length === 0) return null;
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-400 truncate',
          className
        )}
        role="status"
        aria-live="polite"
      >
        <TypingDots dotClassName="w-1 h-1" />
        <span className="truncate">{getPlainTypingTooltip(typingUsers)}</span>
      </span>
    );
  }

  // Default 'bar' variant — fixed-height status strip placed above composer
  return (
    <div
      className={cn('px-3 bg-white dark:bg-zinc-950 shrink-0', className)}
      role="status"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {typingUsers.length > 0 && (
          <motion.div
            key="typing-bar"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 26 }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className={cn('h-[26px] flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400', innerClassName)}>
              {/* Compact overlapping mini-avatars (up to 3) */}
              <div className="flex items-center -space-x-1.5 shrink-0">
                {typingUsers.slice(0, 3).map((u) => (
                  <div
                    key={u.userId}
                    title={u.userName}
                    className="w-4 h-4 rounded-full bg-indigo-100 dark:bg-indigo-950 border border-white dark:border-zinc-950 flex items-center justify-center text-[8px] font-bold text-indigo-700 dark:text-indigo-300 overflow-hidden shrink-0"
                  >
                    {u.avatarUrl ? (
                      <img src={u.avatarUrl} alt={u.userName} className="w-full h-full object-cover" />
                    ) : (
                      u.userName.charAt(0).toUpperCase()
                    )}
                  </div>
                ))}
              </div>

              <TypingDots />

              <span className="truncate">{formatTypingLabel(typingUsers)}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
