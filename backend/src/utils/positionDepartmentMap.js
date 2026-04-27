/**
 * Map job title (Position) from fingerprint Excel to internal department names.
 * File "new fingerprint Last.xlsx" has no Department column — we infer from Position.
 * Extend this map if you add new titles.
 */
const EXACT_TITLE_TO_DEPARTMENT = {
  "Branch's Manager": 'Management',
  'Branch Manager': 'Management',
  'Assistant Manager': 'Management',
  'Assistant manager': 'Management',
  'Marketing Manager': 'Marketing',
  'Team Leader Marketing': 'Marketing',
  'Telesales Supervisor': 'Sales & Telesales',
  Telesales: 'Sales & Telesales',
  'Team Leader': 'Sales & Telesales',
  'Senior Sales Account': 'Sales & Telesales',
  'Travel Support Specialist': 'Operations',
  'Quality Assurance': 'Quality',
  'HR Generalist': 'Human Resources',
  'Senior Accountant': 'Finance & Accounting',
  Accountant: 'Finance & Accounting',
  IT: 'IT',
  'Video Editor': 'Creative & Media',
  'Graphic Designer': 'Creative & Media',
  Moderator: 'Creative & Media',
  'Team Leader Admin': 'Administration',
  'Senior Admin': 'Administration',
  Admin: 'Administration',
  'Office Boy': 'General Services',
  'Office Girl': 'General Services',
  Barista: 'General Services',
  Security: 'General Services',
  Instructor: 'Training & Instruction',
  instructor: 'Training & Instruction',
  'Co - instructor': 'Training & Instruction',
  'Supervisor Instructor': 'Training & Instruction',
  'Senior SuperVisor Instructor': 'Training & Instruction',
  'mentor instructor': 'Training & Instruction',
};

/**
 * @param {string} position
 * @returns {string|null} department name or null
 */
function departmentNameFromPosition(position) {
  const p = String(position || '').trim();
  if (!p) return null;
  if (Object.prototype.hasOwnProperty.call(EXACT_TITLE_TO_DEPARTMENT, p)) {
    return EXACT_TITLE_TO_DEPARTMENT[p];
  }
  const lower = p.toLowerCase();
  if (lower.includes('telesale') || lower === 'team leader' || lower.includes('sales account')) {
    return 'Sales & Telesales';
  }
  if (lower.includes('instructor') || lower.includes('mentor')) {
    return 'Training & Instruction';
  }
  if (lower.includes('account') || lower.includes('finance')) {
    return 'Finance & Accounting';
  }
  if (lower.includes('hr') || lower.includes('human')) {
    return 'Human Resources';
  }
  if (lower.includes('market')) {
    return 'Marketing';
  }
  if (lower === 'it' || lower.includes('information technology')) {
    return 'IT';
  }
  return 'Other';
}

module.exports = {
  EXACT_TITLE_TO_DEPARTMENT,
  departmentNameFromPosition,
};
