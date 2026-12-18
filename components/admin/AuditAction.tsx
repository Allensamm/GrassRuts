const LABELS: Record<string, string> = {
  'agency.created': 'Onboarded agency',
  'agency.updated': 'Updated agency',
  'agency.deactivated': 'Deactivated agency',
  'agency.reactivated': 'Reactivated agency',
  'staff.created': 'Created staff account',
  'staff.link_created': 'Created sign-in link',
  'staff.deactivated': 'Deactivated staff account',
  'staff.reactivated': 'Reactivated staff account',
  'issue.status_changed': 'Changed issue status',
  'issue.assigned': 'Assigned issue',
  'issue.unassigned': 'Removed issue assignment',
  'issue.flag_cleared': 'Confirmed support is genuine',
  'issue.escalation_rejected': 'Rejected escalation',
  'issue.edited': 'Edited issue text',
  'issue.published': 'Published held report',
  'issue.rejected': 'Rejected or hid report',
  'issue.deleted': 'Deleted issue',
  'category.updated': 'Updated category',
}

export function auditLabel(action: string) {
  return LABELS[action] ?? action
}
