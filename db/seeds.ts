import { upsertTemplate, templateCount } from './client'

const TEMPLATES = [
  // ── HR ────────────────────────────────────────────────────────────────────
  {
    id: 'hr-employee-onboarding',
    name: 'Employee Onboarding',
    domain: 'hr',
    description: 'End-to-end onboarding process for new hires from offer acceptance to day-90 check-in.',
    trigger_type: 'event',
    tags: 'onboarding,new hire,HR,orientation,equipment,access',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Send Offer Letter & Contracts',    owner_role: 'HR Manager',       description: 'Prepare and send signed offer letter, NDA, and tax forms.', duration: '1 day' },
        { id: 'n2', type: 'task',          label: 'IT Equipment Provisioning',        owner_role: 'IT',               description: 'Provision laptop, phone, and software accounts.', duration: '2 days' },
        { id: 'n3', type: 'approval-gate', label: 'Background Check Clearance',       owner_role: 'HR',               description: 'Confirm background check is completed and cleared.', duration: '3–5 days' },
        { id: 'n4', type: 'parallel',      label: 'Pre-boarding Tasks',               owner_role: 'HR + IT',          description: 'Simultaneously: set up accounts, prepare desk, add to org chart.', duration: '1 day' },
        { id: 'n5', type: 'task',          label: 'Day 1 Orientation',                owner_role: 'HR Manager',       description: 'Company overview, culture, policies, meet the team.', duration: '1 day' },
        { id: 'n6', type: 'task',          label: 'Role-Specific Training',           owner_role: 'Direct Manager',   description: 'Domain tools, team processes, key projects intro.', duration: '1 week' },
        { id: 'n7', type: 'task',          label: '30/60/90-Day Check-in',            owner_role: 'HR + Manager',     description: 'Structured milestone reviews with feedback.', duration: 'Ongoing' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4' },
        { id: 'e4', from: 'n4', to: 'n5' },
        { id: 'e5', from: 'n5', to: 'n6' },
        { id: 'e6', from: 'n6', to: 'n7' },
      ],
    }),
  },
  {
    id: 'hr-offboarding',
    name: 'Employee Offboarding',
    domain: 'hr',
    description: 'Structured exit process covering knowledge transfer, access revocation, and final payroll.',
    trigger_type: 'event',
    tags: 'offboarding,exit,resignation,termination,HR,access revocation',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Receive Resignation / Notice',     owner_role: 'HR Manager',     description: 'Log resignation, confirm last working day.', duration: '1 day' },
        { id: 'n2', type: 'task',          label: 'Exit Interview',                   owner_role: 'HR',             description: 'Structured interview to capture feedback.', duration: '1 hour' },
        { id: 'n3', type: 'task',          label: 'Knowledge Transfer',               owner_role: 'Direct Manager', description: 'Document ongoing work, hand off projects and contacts.', duration: '1–2 weeks' },
        { id: 'n4', type: 'parallel',      label: 'Simultaneous Offboarding Tasks',   owner_role: 'IT + Finance',   description: 'IT: schedule access revocation. Finance: calculate final pay.', duration: '3 days' },
        { id: 'n5', type: 'approval-gate', label: 'Final Day Access Revocation',      owner_role: 'IT',             description: 'Revoke all system access on last working day.', duration: '1 day' },
        { id: 'n6', type: 'task',          label: 'Final Payroll & Benefits Closure', owner_role: 'Finance',        description: 'Process final salary, expense claims, benefit termination.', duration: '1–3 days' },
        { id: 'n7', type: 'notification',  label: 'Offboarding Complete Notification',owner_role: 'HR',             description: 'Notify all stakeholders that offboarding is complete.', duration: '1 hour' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4' },
        { id: 'e4', from: 'n4', to: 'n5' },
        { id: 'e5', from: 'n5', to: 'n6' },
        { id: 'e6', from: 'n6', to: 'n7' },
      ],
    }),
  },
  {
    id: 'hr-leave-approval',
    name: 'Leave Approval',
    domain: 'hr',
    description: 'Employee leave request from submission to calendar update.',
    trigger_type: 'request',
    tags: 'leave,vacation,absence,PTO,approval,HR',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Employee Submits Leave Request', owner_role: 'Employee',       description: 'Submit dates and leave type via HR system.', duration: '5 min' },
        { id: 'n2', type: 'approval-gate', label: 'Manager Review',                owner_role: 'Line Manager',   description: 'Check team capacity and approve or reject.', duration: '1–2 days' },
        { id: 'n3', type: 'decision',      label: 'Approved?',                     owner_role: 'System',         description: 'Branch on manager decision.', duration: 'instant' },
        { id: 'n4', type: 'notification',  label: 'Notify Employee — Approved',    owner_role: 'HR System',      description: 'Send approval email and update HR calendar.', duration: 'instant' },
        { id: 'n5', type: 'notification',  label: 'Notify Employee — Rejected',    owner_role: 'HR System',      description: 'Send rejection email with reason.', duration: 'instant' },
        { id: 'n6', type: 'task',          label: 'Update Leave Balance',          owner_role: 'HR',             description: 'Deduct approved days from leave balance.', duration: '1 hour' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4', label: 'Approved' },
        { id: 'e4', from: 'n3', to: 'n5', label: 'Rejected' },
        { id: 'e5', from: 'n4', to: 'n6' },
      ],
    }),
  },
  {
    id: 'hr-performance-review',
    name: 'Performance Review',
    domain: 'hr',
    description: 'Annual performance review cycle from self-assessment to final rating.',
    trigger_type: 'schedule',
    tags: 'performance,review,appraisal,feedback,rating,HR,annual',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Self-Assessment Submission',   owner_role: 'Employee',     description: 'Employee completes self-evaluation form.', duration: '1 week' },
        { id: 'n2', type: 'task',          label: 'Peer Feedback Collection',     owner_role: 'HR System',    description: 'Collect 360 feedback from nominated peers.', duration: '1 week' },
        { id: 'n3', type: 'task',          label: 'Manager Assessment',           owner_role: 'Line Manager', description: 'Manager reviews self-assessment + peer feedback, adds own notes.', duration: '3 days' },
        { id: 'n4', type: 'approval-gate', label: 'HR Calibration Session',       owner_role: 'HR Director',  description: 'HR reviews all manager ratings for consistency.', duration: '2 days' },
        { id: 'n5', type: 'task',          label: 'Performance Review Meeting',   owner_role: 'Manager',      description: 'One-on-one meeting to discuss ratings and development plan.', duration: '1 hour' },
        { id: 'n6', type: 'task',          label: 'Finalise Development Plan',    owner_role: 'Manager + Employee', description: 'Agree on goals, training, and promotion criteria for next cycle.', duration: '2 days' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4' },
        { id: 'e4', from: 'n4', to: 'n5' },
        { id: 'e5', from: 'n5', to: 'n6' },
      ],
    }),
  },

  // ── Finance ───────────────────────────────────────────────────────────────
  {
    id: 'finance-invoice-approval',
    name: 'Invoice Approval',
    domain: 'finance',
    description: 'Vendor invoice received, reviewed, approved, and paid.',
    trigger_type: 'event',
    tags: 'invoice,vendor,payment,approval,finance,accounts payable',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Invoice Received',                owner_role: 'Accounts Payable', description: 'Log invoice in finance system, attach PDF.', duration: '30 min' },
        { id: 'n2', type: 'task',          label: 'Three-Way Match',                 owner_role: 'AP Analyst',       description: 'Match invoice to PO and goods receipt.', duration: '1 day' },
        { id: 'n3', type: 'decision',      label: 'Match Successful?',               owner_role: 'System',           description: 'Branch on whether PO/receipt/invoice align.', duration: 'instant' },
        { id: 'n4', type: 'approval-gate', label: 'Finance Manager Approval',        owner_role: 'Finance Manager',  description: 'Approve invoices > $5,000.', duration: '1 day' },
        { id: 'n5', type: 'task',          label: 'Flag & Return to Vendor',         owner_role: 'AP Analyst',       description: 'Raise discrepancy, request revised invoice.', duration: '2 days' },
        { id: 'n6', type: 'task',          label: 'Schedule Payment',                owner_role: 'Finance',          description: 'Add to payment run on next payment date.', duration: '1 day' },
        { id: 'n7', type: 'notification',  label: 'Payment Confirmation Sent',       owner_role: 'System',           description: 'Send remittance advice to vendor.', duration: 'instant' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4', label: 'Match OK' },
        { id: 'e4', from: 'n3', to: 'n5', label: 'Discrepancy' },
        { id: 'e5', from: 'n4', to: 'n6' },
        { id: 'e6', from: 'n6', to: 'n7' },
      ],
    }),
  },
  {
    id: 'finance-expense-reimbursement',
    name: 'Expense Reimbursement',
    domain: 'finance',
    description: 'Employee expense claim submission to reimbursement.',
    trigger_type: 'request',
    tags: 'expense,reimbursement,claim,receipt,finance,employee',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Employee Submits Expense Claim',  owner_role: 'Employee',         description: 'Upload receipts and complete expense form.', duration: '30 min' },
        { id: 'n2', type: 'approval-gate', label: 'Manager Approval',               owner_role: 'Line Manager',     description: 'Review claim for business purpose and policy compliance.', duration: '2 days' },
        { id: 'n3', type: 'decision',      label: 'Within Policy Limits?',           owner_role: 'Finance System',   description: 'Automated check against expense policy rules.', duration: 'instant' },
        { id: 'n4', type: 'approval-gate', label: 'Finance Review (Over Limit)',     owner_role: 'Finance Manager',  description: 'Manual review of claims exceeding per-diem limits.', duration: '1 day' },
        { id: 'n5', type: 'task',          label: 'Process Reimbursement',           owner_role: 'Finance',          description: 'Add to payroll or direct payment run.', duration: '1–3 days' },
        { id: 'n6', type: 'notification',  label: 'Reimbursement Confirmation',      owner_role: 'System',           description: 'Notify employee of payment date and amount.', duration: 'instant' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n5', label: 'Within Limit' },
        { id: 'e4', from: 'n3', to: 'n4', label: 'Exceeds Limit' },
        { id: 'e5', from: 'n4', to: 'n5' },
        { id: 'e6', from: 'n5', to: 'n6' },
      ],
    }),
  },
  {
    id: 'finance-budget-request',
    name: 'Budget Request',
    domain: 'finance',
    description: 'Departmental budget request from justification to CFO sign-off.',
    trigger_type: 'request',
    tags: 'budget,finance,approval,CFO,spend,capex,opex',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Department Head Submits Request', owner_role: 'Department Head',  description: 'Complete budget request form with justification and ROI estimate.', duration: '2 days' },
        { id: 'n2', type: 'task',          label: 'Finance Analyst Review',          owner_role: 'Finance Analyst',  description: 'Validate numbers, check against annual plan.', duration: '2 days' },
        { id: 'n3', type: 'approval-gate', label: 'Finance Manager Approval',        owner_role: 'Finance Manager',  description: 'Review and approve requests < $50k.', duration: '2 days' },
        { id: 'n4', type: 'approval-gate', label: 'CFO Approval',                   owner_role: 'CFO',              description: 'CFO approval required for requests > $50k.', duration: '3 days' },
        { id: 'n5', type: 'decision',      label: 'Approved?',                       owner_role: 'System',           description: 'Branch on final approval decision.', duration: 'instant' },
        { id: 'n6', type: 'task',          label: 'Budget Code Assigned & Activated',owner_role: 'Finance',          description: 'Create cost centre code, notify requestor.', duration: '1 day' },
        { id: 'n7', type: 'notification',  label: 'Request Declined — Notify Team', owner_role: 'Finance',          description: 'Send decline notice with reason.', duration: 'instant' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4' },
        { id: 'e4', from: 'n4', to: 'n5' },
        { id: 'e5', from: 'n5', to: 'n6', label: 'Approved' },
        { id: 'e6', from: 'n5', to: 'n7', label: 'Declined' },
      ],
    }),
  },

  // ── IT ────────────────────────────────────────────────────────────────────
  {
    id: 'it-access-request',
    name: 'IT Access Request',
    domain: 'it',
    description: 'Request and provisioning of system access for employees.',
    trigger_type: 'request',
    tags: 'access,IT,provisioning,permissions,security,system',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Submit Access Request',       owner_role: 'Employee',        description: 'Request access to specific system with business justification.', duration: '10 min' },
        { id: 'n2', type: 'approval-gate', label: 'Manager Approval',           owner_role: 'Line Manager',    description: 'Verify business need for requested access.', duration: '1 day' },
        { id: 'n3', type: 'approval-gate', label: 'Security Review',            owner_role: 'Security Team',   description: 'Review for least-privilege compliance and SoD conflicts.', duration: '1 day' },
        { id: 'n4', type: 'task',          label: 'Provision Access',           owner_role: 'IT Admin',        description: 'Grant access in directory / application.', duration: '4 hours' },
        { id: 'n5', type: 'notification',  label: 'Notify User & Log',          owner_role: 'IT System',       description: 'Confirm access granted, log in ITSM system.', duration: 'instant' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4' },
        { id: 'e4', from: 'n4', to: 'n5' },
      ],
    }),
  },
  {
    id: 'it-incident-triage',
    name: 'IT Incident Triage',
    domain: 'it',
    description: 'IT incident from detection to resolution and post-mortem.',
    trigger_type: 'event',
    tags: 'incident,triage,IT,outage,P1,P2,support,resolution',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Incident Detected & Logged',    owner_role: 'IT Support / Monitoring', description: 'Log incident in ITSM, assign initial severity.', duration: '15 min' },
        { id: 'n2', type: 'decision',      label: 'Severity P1 or P2?',            owner_role: 'IT Lead',                 description: 'P1 = critical business impact. P2 = significant.', duration: 'instant' },
        { id: 'n3', type: 'task',          label: 'Escalate to On-Call Engineer',  owner_role: 'IT Lead',                 description: 'Page on-call, set up incident bridge call.', duration: '15 min' },
        { id: 'n4', type: 'task',          label: 'Standard Support Queue',        owner_role: 'IT Support',              description: 'Assign to available support engineer.', duration: '4 hours' },
        { id: 'n5', type: 'task',          label: 'Diagnose & Resolve',            owner_role: 'IT Engineer',             description: 'Root cause analysis and fix deployment.', duration: 'variable' },
        { id: 'n6', type: 'notification',  label: 'Stakeholder Update',            owner_role: 'IT Manager',              description: 'Send resolution summary to affected stakeholders.', duration: '30 min' },
        { id: 'n7', type: 'task',          label: 'Post-Incident Review',          owner_role: 'IT Manager',              description: 'Document root cause, prevention measures.', duration: '2 hours' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3', label: 'P1 / P2' },
        { id: 'e3', from: 'n2', to: 'n4', label: 'P3 / P4' },
        { id: 'e4', from: 'n3', to: 'n5' },
        { id: 'e5', from: 'n4', to: 'n5' },
        { id: 'e6', from: 'n5', to: 'n6' },
        { id: 'e7', from: 'n6', to: 'n7' },
      ],
    }),
  },
  {
    id: 'it-change-management',
    name: 'IT Change Management',
    domain: 'it',
    description: 'Controlled process for deploying infrastructure or application changes.',
    trigger_type: 'request',
    tags: 'change,deployment,CAB,IT,infrastructure,release,ITSM',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Submit Change Request (RFC)',   owner_role: 'Engineer',           description: 'Document change scope, risk, rollback plan, test results.', duration: '1 day' },
        { id: 'n2', type: 'approval-gate', label: 'CAB Review',                   owner_role: 'Change Advisory Board', description: 'Weekly CAB reviews all standard and emergency changes.', duration: '2–5 days' },
        { id: 'n3', type: 'decision',      label: 'Approved?',                    owner_role: 'CAB Chair',           description: 'Branch on CAB decision.', duration: 'instant' },
        { id: 'n4', type: 'task',          label: 'Schedule Maintenance Window',  owner_role: 'IT Operations',      description: 'Book change window, notify affected users.', duration: '1 day' },
        { id: 'n5', type: 'task',          label: 'Deploy Change',                owner_role: 'Engineer',           description: 'Execute change per runbook. Monitor for issues.', duration: 'variable' },
        { id: 'n6', type: 'task',          label: 'Post-Implementation Review',   owner_role: 'IT Manager',         description: 'Verify change success, close RFC.', duration: '1 day' },
        { id: 'n7', type: 'notification',  label: 'Change Rejected — Return RFC', owner_role: 'CAB',                description: 'Notify requester with rejection reason.', duration: 'instant' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4', label: 'Approved' },
        { id: 'e4', from: 'n3', to: 'n7', label: 'Rejected' },
        { id: 'e5', from: 'n4', to: 'n5' },
        { id: 'e6', from: 'n5', to: 'n6' },
      ],
    }),
  },

  // ── Product ───────────────────────────────────────────────────────────────
  {
    id: 'product-feature-request',
    name: 'Feature Request',
    domain: 'product',
    description: 'Customer or internal feature idea from submission to roadmap decision.',
    trigger_type: 'request',
    tags: 'feature,product,roadmap,backlog,prioritisation,PM',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Feature Request Submitted',     owner_role: 'Customer / Internal', description: 'Log request with use case and business value.', duration: '30 min' },
        { id: 'n2', type: 'task',          label: 'PM Triage & De-duplication',   owner_role: 'Product Manager',    description: 'Check for existing similar requests. Merge or log new.', duration: '1 day' },
        { id: 'n3', type: 'task',          label: 'Technical Feasibility Check',  owner_role: 'Engineering Lead',   description: 'High-level effort estimate and dependency check.', duration: '3 days' },
        { id: 'n4', type: 'decision',      label: 'Add to Roadmap?',              owner_role: 'Product Lead',       description: 'Evaluate against strategic priorities and capacity.', duration: '1 week' },
        { id: 'n5', type: 'task',          label: 'Add to Product Backlog',       owner_role: 'Product Manager',    description: 'Create spec, add to backlog with priority score.', duration: '2 days' },
        { id: 'n6', type: 'notification',  label: 'Notify Requester of Decision', owner_role: 'PM System',          description: 'Email outcome with ETA or decline reason.', duration: 'instant' },
        { id: 'n7', type: 'notification',  label: 'Decline & Archive',            owner_role: 'Product Manager',   description: 'Archive with reason, notify requester.', duration: 'instant' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4' },
        { id: 'e4', from: 'n4', to: 'n5', label: 'Add to Roadmap' },
        { id: 'e5', from: 'n4', to: 'n7', label: 'Decline' },
        { id: 'e6', from: 'n5', to: 'n6' },
      ],
    }),
  },
  {
    id: 'product-release-checklist',
    name: 'Release Checklist',
    domain: 'product',
    description: 'Pre and post-release process for shipping a product update.',
    trigger_type: 'schedule',
    tags: 'release,deploy,checklist,product,QA,launch,go-live',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Feature Freeze & Code Cutoff',  owner_role: 'Engineering Lead',  description: 'Stop new features, only bug fixes allowed.', duration: '1 day' },
        { id: 'n2', type: 'task',          label: 'QA Regression Testing',         owner_role: 'QA Team',           description: 'Run full regression suite, document failures.', duration: '3 days' },
        { id: 'n3', type: 'approval-gate', label: 'QA Sign-Off',                   owner_role: 'QA Lead',           description: 'QA lead confirms no critical bugs outstanding.', duration: '1 day' },
        { id: 'n4', type: 'task',          label: 'Staging Deployment & Smoke Test',owner_role: 'DevOps',            description: 'Deploy to staging, run smoke test suite.', duration: '4 hours' },
        { id: 'n5', type: 'approval-gate', label: 'Product & Stakeholder Sign-Off',owner_role: 'Product Manager',   description: 'PM and business stakeholders confirm release readiness.', duration: '1 day' },
        { id: 'n6', type: 'task',          label: 'Production Deployment',         owner_role: 'DevOps',            description: 'Deploy to production in maintenance window.', duration: '2 hours' },
        { id: 'n7', type: 'task',          label: 'Post-Release Monitoring',       owner_role: 'Engineering + DevOps', description: 'Monitor error rates, performance metrics for 24 hours.', duration: '24 hours' },
        { id: 'n8', type: 'notification',  label: 'Release Notes Published',       owner_role: 'Product Manager',   description: 'Publish changelog to customers and internal comms.', duration: '2 hours' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4' },
        { id: 'e4', from: 'n4', to: 'n5' },
        { id: 'e5', from: 'n5', to: 'n6' },
        { id: 'e6', from: 'n6', to: 'n7' },
        { id: 'e7', from: 'n7', to: 'n8' },
      ],
    }),
  },

  // ── Customer Support ──────────────────────────────────────────────────────
  {
    id: 'cs-escalation-handling',
    name: 'Customer Escalation Handling',
    domain: 'customer-support',
    description: 'Structured escalation from frontline support to resolution and account recovery.',
    trigger_type: 'event',
    tags: 'escalation,customer,support,complaint,churn,retention,CX',
    graph: JSON.stringify({
      nodes: [
        { id: 'n1', type: 'task',          label: 'Escalation Received',            owner_role: 'Support Agent',    description: 'Log escalation, tag severity (angry/at-risk/churned).', duration: '15 min' },
        { id: 'n2', type: 'task',          label: 'Assign Escalation Owner',        owner_role: 'Support Manager',  description: 'Assign to senior support or CSM based on account value.', duration: '1 hour' },
        { id: 'n3', type: 'decision',      label: 'Enterprise / High-Value Account?',owner_role: 'System',           description: 'Route based on contract value.', duration: 'instant' },
        { id: 'n4', type: 'task',          label: 'Executive Sponsor Contact',      owner_role: 'VP Customer Success', description: 'VP reaches out within 2 hours for enterprise accounts.', duration: '2 hours' },
        { id: 'n5', type: 'task',          label: 'Senior Support Resolution',      owner_role: 'Senior Support',   description: 'Investigate root cause, provide resolution timeline.', duration: '4 hours' },
        { id: 'n6', type: 'task',          label: 'Resolve & Root Cause Fix',       owner_role: 'Support + Engineering', description: 'Fix issue, apply workaround if needed.', duration: 'variable' },
        { id: 'n7', type: 'task',          label: 'Customer Follow-up & Recovery',  owner_role: 'CSM',              description: 'Check satisfaction, offer goodwill if appropriate.', duration: '2 days' },
        { id: 'n8', type: 'task',          label: 'Internal Debrief',               owner_role: 'Support Manager',  description: 'Document lessons learned, update playbook.', duration: '1 hour' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3' },
        { id: 'e3', from: 'n3', to: 'n4', label: 'Enterprise' },
        { id: 'e4', from: 'n3', to: 'n5', label: 'Standard' },
        { id: 'e5', from: 'n4', to: 'n6' },
        { id: 'e6', from: 'n5', to: 'n6' },
        { id: 'e7', from: 'n6', to: 'n7' },
        { id: 'e8', from: 'n7', to: 'n8' },
      ],
    }),
  },
]

export function runSeeds() {
  if (templateCount() > 0) return
  const now = new Date().toISOString()
  for (const t of TEMPLATES) {
    upsertTemplate({ ...t, created_at: now })
  }
  console.log(`Seeded ${TEMPLATES.length} workflow templates`)
}
