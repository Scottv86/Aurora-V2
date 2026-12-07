import express from 'express';
import { TenantRequest } from '../middleware/tenantMiddleware';
import { globalPrisma } from '../lib/prisma';
import { recordAudit } from '../lib/audit';

const router = express.Router();

async function resolveCurrentMember(db: any, tenantId: string, userId?: string, email?: string) {
  if (userId) {
    const m = await db.tenantMember.findFirst({ where: { userId, tenantId } });
    if (m) return m;
  }
  if (email) {
    const m = await db.tenantMember.findFirst({ where: { workEmail: email, tenantId } });
    if (m) return m;
  }
  return await db.tenantMember.findFirst({ where: { tenantId, isSynthetic: false } });
}

function generateCaseCode(): string {
  const year = new Date().getFullYear();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `ETH-${year}-${num}`;
}

// ============================================================================
// EMPLOYEE SELF-SERVICE (ESS) ENDPOINTS
// ============================================================================

// GET /api/hr/me/overview - Fetch Training, Performance, Safety & Complaints for logged-in member
router.get('/me/overview', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const member = await resolveCurrentMember(db, tenantId, req.user?.uid, req.user?.email);

    if (!member) {
      return res.json({
        training: { courses: [], assignments: [] },
        performance: { goals: [], reviews: [] },
        safety: { incidents: [], ergonomicAssessments: [] },
        complaints: { cases: [] }
      });
    }

    const memberId = member.id;

    let [courses, assignments, goals, reviews, incidents, ergonomicAssessments, complaints] = await Promise.all([
      db.trainingCourse.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' } }),
      db.trainingAssignment.findMany({ where: { tenantId, memberId }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }] }),
      db.performanceGoal.findMany({ where: { tenantId, memberId }, orderBy: { createdAt: 'desc' } }),
      db.performanceReview.findMany({ where: { tenantId, memberId }, orderBy: { createdAt: 'desc' } }),
      db.safetyIncident.findMany({ where: { tenantId, memberId }, orderBy: { occurredAt: 'desc' } }),
      db.ergonomicAssessment.findMany({ where: { tenantId, memberId }, orderBy: { completedAt: 'desc' } }),
      db.workplaceComplaint.findMany({
        where: { tenantId, memberId, isAnonymous: false },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    // Seed baseline induction & mandatory compliance courses if tenant catalog is empty
    if (courses.length === 0) {
      const seedCourses = [
        {
          tenantId,
          title: 'Workplace Health & Safety (WHS) Induction',
          category: 'INDUCTION',
          provider: 'Aurora People & Safety',
          description: 'Core site safety, emergency evacuation, hazard reporting, and ergonomic basics.',
          durationMinutes: 30,
          isMandatory: true,
          recurrenceMonths: 12
        },
        {
          tenantId,
          title: 'Information Security & Privacy Compliance',
          category: 'COMPLIANCE',
          provider: 'Security Operations',
          description: 'Data classification, phishing awareness, ISO 27001 controls, and privacy obligations.',
          durationMinutes: 45,
          isMandatory: true,
          recurrenceMonths: 12
        },
        {
          tenantId,
          title: 'Code of Conduct & Respectful Workplace',
          category: 'COMPLIANCE',
          provider: 'People & Culture',
          description: 'Anti-bullying, anti-harassment, equal opportunity, and whistleblower protections.',
          durationMinutes: 35,
          isMandatory: true,
          recurrenceMonths: 24
        },
        {
          tenantId,
          title: 'Effective Feedback & Leadership Foundations',
          category: 'WORKPLACE',
          provider: 'Aurora Learning Academy',
          description: 'Practical coaching, structured 1:1s, and constructive peer feedback techniques.',
          durationMinutes: 60,
          isMandatory: false,
          recurrenceMonths: null
        }
      ];

      for (const c of seedCourses) {
        await db.trainingCourse.create({ data: c }).catch(() => {});
      }
      courses = await db.trainingCourse.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' } });
    }

    // Auto-assign mandatory courses to the member if they have no assignments yet
    if (assignments.length === 0 && courses.length > 0) {
      const mandatory = courses.filter((c: any) => c.isMandatory);
      const dueIn30 = new Date(Date.now() + 30 * 24 * 3600 * 1000);
      for (const c of mandatory) {
        await db.trainingAssignment.create({
          data: {
            tenantId,
            memberId,
            courseId: c.id,
            title: c.title,
            category: c.category,
            provider: c.provider,
            status: c.category === 'INDUCTION' ? 'Completed' : 'Assigned',
            dueDate: dueIn30,
            completedAt: c.category === 'INDUCTION' ? new Date(Date.now() - 14 * 24 * 3600 * 1000) : null,
            expiryDate: c.category === 'INDUCTION' && c.recurrenceMonths
              ? new Date(Date.now() + c.recurrenceMonths * 30 * 24 * 3600 * 1000)
              : null
          }
        }).catch(() => {});
      }
      assignments = await db.trainingAssignment.findMany({ where: { tenantId, memberId }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }] });
    }

    res.json({
      training: { courses, assignments },
      performance: { goals, reviews },
      safety: { incidents, ergonomicAssessments },
      complaints: { cases: complaints }
    });
  } catch (err: any) {
    console.error('[HR API] GET /me/overview Error:', err);
    res.status(500).json({ error: err.message || 'Failed to load HR data' });
  }
});

// ---- TRAINING ESS ----

router.post('/me/training', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const member = await resolveCurrentMember(db, tenantId, req.user?.uid, req.user?.email);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const { courseId, title, category, provider, dueDate, completedAt, certificateRef, notes } = req.body;
    let resolvedTitle = title;
    let resolvedCategory = category || 'EXTERNAL';
    let resolvedProvider = provider || null;

    if (courseId) {
      const course = await db.trainingCourse.findFirst({ where: { id: courseId, tenantId } });
      if (course) {
        resolvedTitle = course.title;
        resolvedCategory = course.category;
        resolvedProvider = course.provider;
      }
    }

    if (!resolvedTitle) return res.status(400).json({ error: 'Course or program title is required' });

    const isCompleted = Boolean(completedAt);
    const created = await db.trainingAssignment.create({
      data: {
        tenantId,
        memberId: member.id,
        courseId: courseId || null,
        title: String(resolvedTitle).trim(),
        category: resolvedCategory,
        provider: resolvedProvider,
        status: isCompleted ? 'Completed' : 'In Progress',
        dueDate: dueDate ? new Date(dueDate) : null,
        completedAt: completedAt ? new Date(completedAt) : null,
        certificateRef: certificateRef || null,
        notes: notes || null
      }
    });

    res.status(201).json(created);
  } catch (err: any) {
    console.error('[HR API] POST /me/training Error:', err);
    res.status(500).json({ error: err.message || 'Failed to add training' });
  }
});

router.put('/me/training/:id/complete', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { certificateRef, score } = req.body || {};

    const existing = await db.trainingAssignment.findFirst({
      where: { id, tenantId },
      include: { course: true }
    });
    if (!existing) return res.status(404).json({ error: 'Training assignment not found' });

    const completedAt = new Date();
    const recurrenceMonths = existing.course?.recurrenceMonths || null;
    const expiryDate = recurrenceMonths
      ? new Date(completedAt.getTime() + recurrenceMonths * 30 * 24 * 3600 * 1000)
      : null;

    const updated = await db.trainingAssignment.update({
      where: { id },
      data: {
        status: 'Completed',
        completedAt,
        expiryDate,
        certificateRef: certificateRef || existing.certificateRef,
        score: score !== undefined ? parseInt(score, 10) : existing.score
      }
    });

    res.json(updated);
  } catch (err: any) {
    console.error('[HR API] Complete Training Error:', err);
    res.status(500).json({ error: err.message || 'Failed to complete training' });
  }
});

// ---- PERFORMANCE ESS ----

router.post('/me/goals', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const member = await resolveCurrentMember(db, tenantId, req.user?.uid, req.user?.email);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const { title, category, description, actionSteps, successMeasure, targetDate } = req.body;
    if (!title || !String(title).trim()) return res.status(400).json({ error: 'Goal title is required' });

    const goal = await db.performanceGoal.create({
      data: {
        tenantId,
        memberId: member.id,
        title: String(title).trim(),
        category: category || 'PDP',
        description: description || null,
        actionSteps: actionSteps || null,
        successMeasure: successMeasure || null,
        targetDate: targetDate ? new Date(targetDate) : null,
        progress: 0,
        status: 'On Track'
      }
    });

    res.status(201).json(goal);
  } catch (err: any) {
    console.error('[HR API] Create Goal Error:', err);
    res.status(500).json({ error: err.message || 'Failed to create PDP goal' });
  }
});

router.put('/me/goals/:id', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { progress, status, actionSteps, description } = req.body;

    const existing = await db.performanceGoal.findFirst({ where: { id, tenantId } });
    if (!existing) return res.status(404).json({ error: 'Goal not found' });

    const nextProgress = progress !== undefined ? Math.max(0, Math.min(100, parseInt(progress, 10) || 0)) : existing.progress;
    const nextStatus = status || (nextProgress >= 100 ? 'Completed' : existing.status);

    const updated = await db.performanceGoal.update({
      where: { id },
      data: {
        progress: nextProgress,
        status: nextStatus,
        actionSteps: actionSteps !== undefined ? actionSteps : existing.actionSteps,
        description: description !== undefined ? description : existing.description
      }
    });

    res.json(updated);
  } catch (err: any) {
    console.error('[HR API] Update Goal Error:', err);
    res.status(500).json({ error: err.message || 'Failed to update goal' });
  }
});

router.delete('/me/goals/:id', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    await db.performanceGoal.deleteMany({ where: { id, tenantId } });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to delete goal' });
  }
});

router.post('/me/reviews', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const member = await resolveCurrentMember(db, tenantId, req.user?.uid, req.user?.email);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const { cycleName, reviewType, selfAssessment, selfRating } = req.body;
    if (!cycleName) return res.status(400).json({ error: 'Review cycle name is required' });

    const review = await db.performanceReview.create({
      data: {
        tenantId,
        memberId: member.id,
        cycleName: String(cycleName).trim(),
        reviewType: reviewType || 'Check-In',
        status: selfAssessment ? 'Manager Review' : 'Self-Assessment',
        selfAssessment: selfAssessment || null,
        selfRating: selfRating ? parseInt(selfRating, 10) : null
      }
    });

    res.status(201).json(review);
  } catch (err: any) {
    console.error('[HR API] Create Review Error:', err);
    res.status(500).json({ error: err.message || 'Failed to create performance review' });
  }
});

router.put('/me/reviews/:id/self-assess', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { selfAssessment, selfRating } = req.body;

    const updated = await db.performanceReview.update({
      where: { id },
      data: {
        selfAssessment: selfAssessment || '',
        selfRating: selfRating ? parseInt(selfRating, 10) : null,
        status: 'Manager Review'
      }
    });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to submit self-assessment' });
  }
});

router.put('/me/reviews/:id/sign-off', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const { id } = req.params;
    const updated = await db.performanceReview.update({
      where: { id },
      data: {
        signedOffByEmployeeAt: new Date(),
        status: 'Completed'
      }
    });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to sign off review' });
  }
});

// ---- SAFETY (WHS) ESS ----

router.post('/me/safety/incidents', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const member = await resolveCurrentMember(db, tenantId, req.user?.uid, req.user?.email);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const { kind, category, severity, occurredAt, location, title, description, immediateAction, witnesses, isNotifiable } = req.body;
    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required' });
    }

    const incident = await db.safetyIncident.create({
      data: {
        tenantId,
        memberId: member.id,
        kind: kind || 'INCIDENT',
        category: category || 'Workplace Safety',
        severity: severity || 'Low',
        occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
        location: location || null,
        title: String(title).trim(),
        description: String(description).trim(),
        immediateAction: immediateAction || null,
        witnesses: witnesses || null,
        isNotifiable: Boolean(isNotifiable),
        status: 'Reported'
      }
    });

    await recordAudit({
      tenantId,
      actorId: req.user?.uid || member.id,
      action: 'SAFETY_INCIDENT_REPORTED',
      resourceId: incident.id,
      newValue: { kind: incident.kind, severity: incident.severity, isNotifiable: incident.isNotifiable }
    });

    res.status(201).json(incident);
  } catch (err: any) {
    console.error('[HR API] Report Safety Incident Error:', err);
    res.status(500).json({ error: err.message || 'Failed to log safety report' });
  }
});

router.post('/me/safety/ergonomics', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const member = await resolveCurrentMember(db, tenantId, req.user?.uid, req.user?.email);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const { workstation, checklist, notes } = req.body;
    const values = checklist && typeof checklist === 'object' ? Object.values(checklist) : [];
    const allChecked = values.length > 0 && values.every(Boolean);
    const nextReview = new Date();
    nextReview.setFullYear(nextReview.getFullYear() + 1);

    const assessment = await db.ergonomicAssessment.create({
      data: {
        tenantId,
        memberId: member.id,
        workstation: workstation || 'Home Office',
        checklist: checklist || {},
        status: allChecked ? 'Compliant' : 'Action Needed',
        notes: notes || null,
        completedAt: new Date(),
        nextReviewDate: nextReview
      }
    });

    res.status(201).json(assessment);
  } catch (err: any) {
    console.error('[HR API] Ergonomic Assessment Error:', err);
    res.status(500).json({ error: err.message || 'Failed to save ergonomic assessment' });
  }
});

// ---- COMPLAINTS & WHISTLEBLOWING ESS ----

router.post('/me/complaints', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { category, subject, description, isAnonymous, excludeManager, severity } = req.body;

    if (!subject || !description) {
      return res.status(400).json({ error: 'Subject and description are required' });
    }

    const member = isAnonymous
      ? null
      : await resolveCurrentMember(db, tenantId, req.user?.uid, req.user?.email);

    const caseCode = generateCaseCode();
    const complaint = await db.workplaceComplaint.create({
      data: {
        tenantId,
        memberId: isAnonymous ? null : (member?.id || null),
        caseCode,
        category: category || 'Workplace Dispute',
        subject: String(subject).trim(),
        description: String(description).trim(),
        isAnonymous: Boolean(isAnonymous),
        excludeManager: excludeManager !== undefined ? Boolean(excludeManager) : true,
        severity: severity || 'Medium',
        status: 'Received'
      },
      include: { messages: true }
    });

    res.status(201).json(complaint);
  } catch (err: any) {
    console.error('[HR API] Lodge Complaint Error:', err);
    res.status(500).json({ error: err.message || 'Failed to lodge confidential case' });
  }
});

router.get('/complaints/lookup/:caseCode', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { caseCode } = req.params;

    const complaint = await db.workplaceComplaint.findFirst({
      where: { tenantId, caseCode: caseCode.trim().toUpperCase() },
      include: { messages: { orderBy: { createdAt: 'asc' } } }
    });
    if (!complaint) return res.status(404).json({ error: 'Case code not found' });

    res.json(complaint);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to look up case' });
  }
});

router.post('/complaints/:id/messages', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { id } = req.params;
    const { body, senderRole } = req.body;

    if (!body || !String(body).trim()) {
      return res.status(400).json({ error: 'Message body is required' });
    }

    const complaint = await db.workplaceComplaint.findFirst({ where: { id, tenantId } });
    if (!complaint) return res.status(404).json({ error: 'Case not found' });

    const role = senderRole === 'OFFICER' ? 'OFFICER' : 'EMPLOYEE';
    const label = role === 'OFFICER'
      ? (req.user?.email || 'Ethics & HR Officer')
      : (complaint.isAnonymous ? 'Anonymous Reporter' : 'Employee');

    const msg = await db.complaintMessage.create({
      data: {
        complaintId: complaint.id,
        senderRole: role,
        senderLabel: label,
        body: String(body).trim()
      }
    });

    res.status(201).json(msg);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to send message' });
  }
});

// ============================================================================
// HR PLATFORM MODULE ADMIN ENDPOINTS
// ============================================================================

router.get('/admin/dashboard', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;

    const [courses, assignments, reviews, incidents, complaints, members] = await Promise.all([
      db.trainingCourse.findMany({ where: { tenantId }, orderBy: { createdAt: 'desc' } }),
      db.trainingAssignment.findMany({
        where: { tenantId },
        include: { member: { select: { id: true, firstName: true, familyName: true, workEmail: true } } },
        orderBy: { dueDate: 'asc' },
        take: 100
      }),
      db.performanceReview.findMany({
        where: { tenantId },
        include: { member: { select: { id: true, firstName: true, familyName: true, workEmail: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      db.safetyIncident.findMany({
        where: { tenantId },
        include: { member: { select: { id: true, firstName: true, familyName: true, workEmail: true } } },
        orderBy: { occurredAt: 'desc' },
        take: 100
      }),
      db.workplaceComplaint.findMany({
        where: { tenantId },
        include: {
          member: { select: { id: true, firstName: true, familyName: true, workEmail: true } },
          messages: { orderBy: { createdAt: 'asc' } }
        },
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      db.tenantMember.findMany({
        where: { tenantId, isSynthetic: false, status: 'Active' },
        select: { id: true, firstName: true, familyName: true, workEmail: true }
      })
    ]);

    // Strip reporter identity on anonymous complaints even in admin view
    const sanitizedComplaints = complaints.map((c: any) => ({
      ...c,
      member: c.isAnonymous ? null : c.member
    }));

    const completedTraining = assignments.filter((a: any) => a.status === 'Completed').length;
    const complianceRate = assignments.length > 0 ? Math.round((completedTraining / assignments.length) * 100) : 100;

    res.json({
      metrics: {
        activeMembers: members.length,
        trainingComplianceRate: complianceRate,
        openSafetyIncidents: incidents.filter((i: any) => i.status !== 'Closed').length,
        openComplaints: sanitizedComplaints.filter((c: any) => c.status !== 'Closed' && c.status !== 'Resolved').length,
        activeReviews: reviews.filter((r: any) => r.status !== 'Completed').length
      },
      courses,
      assignments,
      reviews,
      incidents,
      complaints: sanitizedComplaints,
      members
    });
  } catch (err: any) {
    console.error('[HR Admin API] Dashboard Error:', err);
    res.status(500).json({ error: err.message || 'Failed to load HR admin dashboard' });
  }
});

router.post('/admin/courses', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { title, category, provider, description, durationMinutes, isMandatory, recurrenceMonths, assignToAll, dueDate } = req.body;

    if (!title) return res.status(400).json({ error: 'Course title is required' });

    const course = await db.trainingCourse.create({
      data: {
        tenantId,
        title: String(title).trim(),
        category: category || 'COMPLIANCE',
        provider: provider || 'People & Culture',
        description: description || null,
        durationMinutes: parseInt(durationMinutes, 10) || 30,
        isMandatory: Boolean(isMandatory),
        recurrenceMonths: recurrenceMonths ? parseInt(recurrenceMonths, 10) : null
      }
    });

    if (assignToAll) {
      const activeMembers = await db.tenantMember.findMany({
        where: { tenantId, isSynthetic: false, status: 'Active' },
        select: { id: true }
      });
      const due = dueDate ? new Date(dueDate) : new Date(Date.now() + 30 * 24 * 3600 * 1000);
      for (const m of activeMembers) {
        await db.trainingAssignment.create({
          data: {
            tenantId,
            memberId: m.id,
            courseId: course.id,
            title: course.title,
            category: course.category,
            provider: course.provider,
            status: 'Assigned',
            dueDate: due
          }
        }).catch(() => {});
      }
    }

    res.status(201).json(course);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to create course' });
  }
});

router.post('/admin/reviews', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const tenantId = req.tenantId!;
    const { cycleName, reviewType, dueDate, memberId } = req.body;
    if (!cycleName) return res.status(400).json({ error: 'Cycle name is required' });

    const targets = memberId
      ? [{ id: memberId }]
      : await db.tenantMember.findMany({ where: { tenantId, isSynthetic: false, status: 'Active' }, select: { id: true } });

    const created = [];
    for (const m of targets) {
      const r = await db.performanceReview.create({
        data: {
          tenantId,
          memberId: m.id,
          cycleName: String(cycleName).trim(),
          reviewType: reviewType || 'Annual',
          status: 'Self-Assessment',
          dueDate: dueDate ? new Date(dueDate) : null
        }
      });
      created.push(r);
    }

    res.status(201).json({ count: created.length, reviews: created });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to launch review cycle' });
  }
});

router.put('/admin/reviews/:id/assess', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const { id } = req.params;
    const { managerAssessment, managerRating, status } = req.body;

    const updated = await db.performanceReview.update({
      where: { id },
      data: {
        managerAssessment: managerAssessment || '',
        managerRating: managerRating ? parseInt(managerRating, 10) : null,
        reviewerName: req.user?.email || 'Manager',
        signedOffByManagerAt: new Date(),
        status: status || 'Completed'
      }
    });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to save manager assessment' });
  }
});

router.put('/admin/safety/:id', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const { id } = req.params;
    const { status, assignedOfficer, correctiveActions } = req.body;

    const updated = await db.safetyIncident.update({
      where: { id },
      data: {
        status: status || undefined,
        assignedOfficer: assignedOfficer !== undefined ? assignedOfficer : undefined,
        correctiveActions: correctiveActions !== undefined ? correctiveActions : undefined
      }
    });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update safety incident' });
  }
});

router.put('/admin/complaints/:id', async (req: TenantRequest, res) => {
  try {
    const db = req.db || globalPrisma;
    const { id } = req.params;
    const { status, assignedOfficer, resolutionNotes } = req.body;

    const updated = await db.workplaceComplaint.update({
      where: { id },
      data: {
        status: status || undefined,
        assignedOfficer: assignedOfficer !== undefined ? assignedOfficer : undefined,
        resolutionNotes: resolutionNotes !== undefined ? resolutionNotes : undefined
      }
    });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update complaint case' });
  }
});

export default router;
