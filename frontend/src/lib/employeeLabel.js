/** Label for selects/lists: name + employee or biometric code (no email). */
export function formatEmployeePickLabel(e) {
  if (!e) return ''
  const code = e.employeeCode || e.biometricUserId
  return code ? `${e.name} (${code})` : e.name
}
