// Curated starter templates so new users can start fast or explore Plandala v2 features immediately.

import { createEmptyDiagram, uid } from './schema.js';

export function getTemplates() {
  return [
    {
      id: 'tpl-workflow',
      name: 'Approval Workflow',
      description: 'End-to-end project intake, decision branching, labeled arrows, resources & phase box.',
      badge: 'Recommended',
      build: buildApprovalWorkflow
    },
    {
      id: 'tpl-orgchart',
      name: 'Team Org Chart',
      description: 'Clean leadership & functional roles hierarchy with filterable departments.',
      badge: 'Org Chart',
      build: buildOrgChart
    },
    {
      id: 'tpl-decision',
      name: 'Decision Tree',
      description: 'Structured troubleshooting flow with Yes/No link labels and escalation steps.',
      badge: 'Flowchart',
      build: buildDecisionTree
    },
    {
      id: 'tpl-blank',
      name: 'Blank Canvas',
      description: 'Start fresh with a clean canvas and default roles & process shapes.',
      badge: 'Empty',
      build: () => createEmptyDiagram({ title: 'Untitled Plandala', subtitle: 'Workflow Diagram' })
    }
  ];
}

export function buildApprovalWorkflow() {
  const rOps = 'role-ops';
  const rEng = 'role-eng';
  const rRev = 'role-rev';
  const rLead = 'role-lead';

  const ptTerm = 'pt-term';
  const ptProc = 'pt-proc';
  const ptDec = 'pt-dec';
  const ptDoc = 'pt-doc';

  return createEmptyDiagram({
    title: 'Project Delivery Workflow',
    subtitle: 'Intake to Sign-Off',
    roles: [
      { id: rOps, name: 'Operations', color: '#3b82f6' },
      { id: rEng, name: 'Engineering', color: '#10b981' },
      { id: rRev, name: 'Review / QA', color: '#f59e0b' },
      { id: rLead, name: 'Leadership', color: '#8b5cf6' }
    ],
    processTypes: [
      { id: ptTerm, label: 'Start / Finish', shape: 'pill', dashed: false },
      { id: ptProc, label: 'Process Step', shape: 'rect', dashed: false },
      { id: ptDec, label: 'Decision', shape: 'diamond', dashed: false },
      { id: ptDoc, label: 'Deliverable', shape: 'rect', dashed: true }
    ],
    nodes: [
      {
        id: 'n1', name: 'Project Request', roleId: rOps, processTypeId: ptTerm,
        x: 140, y: 260, width: 150, height: 50,
        desc: 'Submit initial project request with **scope, target timeline, and business case**.\n- Confirm stakeholder contact\n- Attach initial site/context notes',
        resources: [
          { text: 'Intake Form Template', url: 'https://plandala.io' },
          { text: 'Shared Requests Folder (Copies Path)', url: '\\\\fileserver\\Projects\\Intake' }
        ]
      },
      {
        id: 'n2', name: 'Technical Scoping', roleId: rEng, processTypeId: ptProc,
        x: 380, y: 260, width: 164, height: 58,
        desc: 'Engineering assesses technical feasibility, constraints, and rough effort.\n- Identify dependencies\n- Flag regulatory or GIS needs',
        resources: []
      },
      {
        id: 'n3', name: 'Scope Approved?', roleId: rRev, processTypeId: ptDec,
        x: 620, y: 260, width: 136, height: 86,
        desc: 'Quality review checks completeness before committing team capacity.',
        resources: []
      },
      {
        id: 'n4', name: 'Revise & Clarify', roleId: rOps, processTypeId: ptProc,
        x: 620, y: 420, width: 156, height: 54,
        desc: 'Follow up with requester to resolve open questions and update the intake package.',
        resources: []
      },
      {
        id: 'n5', name: 'Build & Execute', roleId: rEng, processTypeId: ptProc,
        x: 880, y: 180, width: 164, height: 58,
        desc: 'Execute core deliverables and document key decisions along the way.',
        resources: []
      },
      {
        id: 'n6', name: 'Final Package', roleId: rRev, processTypeId: ptDoc,
        x: 880, y: 330, width: 164, height: 56,
        desc: 'Compiled handover package containing drawings, checklists, and QA sign-off.',
        resources: [
          { text: 'QA Checklist (Local Path)', url: 'S:\\Templates\\QA_Checklist.xlsx' }
        ]
      },
      {
        id: 'n7', name: 'Leadership Sign-Off', roleId: rLead, processTypeId: ptTerm,
        x: 1140, y: 260, width: 168, height: 54,
        desc: 'Final approval and archive into official records.',
        resources: []
      }
    ],
    links: [
      { id: uid('link'), source: 'n1', target: 'n2', arrowMode: 'forward', label: '', sourceAnchor: null, targetAnchor: null, waypoints: [] },
      { id: uid('link'), source: 'n2', target: 'n3', arrowMode: 'forward', label: '', sourceAnchor: null, targetAnchor: null, waypoints: [] },
      { id: uid('link'), source: 'n3', target: 'n5', arrowMode: 'forward', label: 'Yes', sourceAnchor: 'right', targetAnchor: 'left', waypoints: [] },
      { id: uid('link'), source: 'n3', target: 'n4', arrowMode: 'forward', label: 'Needs Info', sourceAnchor: 'bottom', targetAnchor: 'top', waypoints: [] },
      { id: uid('link'), source: 'n4', target: 'n2', arrowMode: 'forward', label: 'Resubmit', sourceAnchor: 'left', targetAnchor: 'bottom', waypoints: [] },
      { id: uid('link'), source: 'n5', target: 'n6', arrowMode: 'forward', label: '', sourceAnchor: 'bottom', targetAnchor: 'top', waypoints: [] },
      { id: uid('link'), source: 'n6', target: 'n7', arrowMode: 'forward', label: 'Ready', sourceAnchor: 'right', targetAnchor: 'left', waypoints: [] }
    ],
    annotations: [
      {
        id: uid('ann'), type: 'rect', x: 760, y: 110, width: 240, height: 290,
        stroke: '#10b981', fill: 'none', strokeWidth: 1.5, dashed: true, opacity: 0.55
      },
      {
        id: uid('ann'), type: 'text', x: 774, y: 134, text: 'DELIVERY PHASE',
        fontSize: 12, bold: true, italic: false, underline: false,
        stroke: '#10b981', fill: 'none', strokeWidth: 1, dashed: false, opacity: 0.9
      }
    ]
  });
}

function buildOrgChart() {
  const rLead = 'role-lead';
  const rPlan = 'role-plan';
  const rEng = 'role-eng';
  const rGis = 'role-gis';
  const ptRole = 'pt-role';
  const ptVac = 'pt-vac';

  return createEmptyDiagram({
    title: 'Team Organization Chart',
    subtitle: 'Structure & Responsibilities',
    labels: { roles: 'Department', processTypes: 'Position Status' },
    roles: [
      { id: rLead, name: 'Leadership', color: '#6366f1' },
      { id: rPlan, name: 'Planning', color: '#0ea5e9' },
      { id: rEng, name: 'Engineering', color: '#10b981' },
      { id: rGis, name: 'GIS & Data', color: '#a855f7' }
    ],
    processTypes: [
      { id: ptRole, label: 'Filled Position', shape: 'rect', dashed: false },
      { id: ptVac, label: 'Open / Hiring', shape: 'rect', dashed: true }
    ],
    nodes: [
      { id: 'o1', name: 'Operations Director\nAlex Morgan', roleId: rLead, processTypeId: ptRole, x: 520, y: 110, width: 184, height: 58, desc: 'Overall strategic direction and resource allocation.', resources: [] },
      { id: 'o2', name: 'Planning Lead\nJordan Taylor', roleId: rPlan, processTypeId: ptRole, x: 240, y: 260, width: 170, height: 56, desc: 'Multi-year scheduling and stakeholder coordination.', resources: [] },
      { id: 'o3', name: 'Engineering Lead\nSam Patel', roleId: rEng, processTypeId: ptRole, x: 520, y: 260, width: 170, height: 56, desc: 'Field engineering, designs, and contract oversight.', resources: [] },
      { id: 'o4', name: 'GIS Specialist\nCasey Lin', roleId: rGis, processTypeId: ptRole, x: 800, y: 260, width: 170, height: 56, desc: 'Spatial analysis, mapping automation, and datasets.', resources: [] },
      { id: 'o5', name: 'Field Technologist\nOpen Role', roleId: rEng, processTypeId: ptVac, x: 520, y: 400, width: 170, height: 54, desc: 'Currently recruiting for field support.', resources: [] }
    ],
    links: [
      { id: uid('link'), source: 'o1', target: 'o2', arrowMode: 'none', label: '', sourceAnchor: 'bottom', targetAnchor: 'top', waypoints: [] },
      { id: uid('link'), source: 'o1', target: 'o3', arrowMode: 'none', label: '', sourceAnchor: 'bottom', targetAnchor: 'top', waypoints: [] },
      { id: uid('link'), source: 'o1', target: 'o4', arrowMode: 'none', label: '', sourceAnchor: 'bottom', targetAnchor: 'top', waypoints: [] },
      { id: uid('link'), source: 'o3', target: 'o5', arrowMode: 'none', label: '', sourceAnchor: 'bottom', targetAnchor: 'top', waypoints: [] }
    ],
    annotations: []
  });
}

function buildDecisionTree() {
  const rTriage = 'role-triage';
  const rAction = 'role-action';
  const rEsc = 'role-esc';
  const ptStart = 'pt-start';
  const ptDec = 'pt-dec';
  const ptStep = 'pt-step';

  return createEmptyDiagram({
    title: 'Issue Triage Flow',
    subtitle: 'Rapid Decision Guide',
    roles: [
      { id: rTriage, name: 'Triage', color: '#0ea5e9' },
      { id: rAction, name: 'Standard Fix', color: '#10b981' },
      { id: rEsc, name: 'Escalation', color: '#ef4444' }
    ],
    processTypes: [
      { id: ptStart, label: 'Trigger', shape: 'pill', dashed: false },
      { id: ptDec, label: 'Decision', shape: 'diamond', dashed: false },
      { id: ptStep, label: 'Action', shape: 'rect', dashed: false }
    ],
    nodes: [
      { id: 'd1', name: 'New Issue Reported', roleId: rTriage, processTypeId: ptStart, x: 160, y: 240, width: 164, height: 50, desc: 'Log report details and timestamp.', resources: [] },
      { id: 'd2', name: 'Safety or Critical Impact?', roleId: rTriage, processTypeId: ptDec, x: 420, y: 240, width: 146, height: 90, desc: 'Assess urgency immediately.', resources: [] },
      { id: 'd3', name: 'Escalate Immediately', roleId: rEsc, processTypeId: ptStep, x: 680, y: 140, width: 168, height: 56, desc: 'Notify on-call manager and trigger response protocol.', resources: [] },
      { id: 'd4', name: 'Assign to Queue', roleId: rAction, processTypeId: ptStep, x: 680, y: 340, width: 168, height: 56, desc: 'Schedule into weekly work plan.', resources: [] }
    ],
    links: [
      { id: uid('link'), source: 'd1', target: 'd2', arrowMode: 'forward', label: '', sourceAnchor: 'right', targetAnchor: 'left', waypoints: [] },
      { id: uid('link'), source: 'd2', target: 'd3', arrowMode: 'forward', label: 'Yes', sourceAnchor: 'right', targetAnchor: 'left', waypoints: [] },
      { id: uid('link'), source: 'd2', target: 'd4', arrowMode: 'forward', label: 'No', sourceAnchor: 'right', targetAnchor: 'left', waypoints: [] }
    ],
    annotations: []
  });
}
