/**
 * Default password generation service.
 *
 * Rules:
 * - Student: FIRSTNAME + DDMMYYYY of student DOB
 * - Teacher: FIRSTNAME + DDMMYYYY of teacher DOB
 * - Parent:  PARENTFIRSTNAME + CHILDFIRSTNAME (of first linked child)
 *
 * Normalization: trim, take first word, uppercase, remove non-letters.
 */

/**
 * Extract and normalize the first name:
 * trim, take first word, uppercase, remove non-letter characters.
 * @param {string} fullName
 * @returns {string}
 */
export function normalizeFirstName(fullName) {
  if (!fullName) return '';
  const trimmed = fullName.trim();
  const firstWord = trimmed.split(/\s+/)[0];
  return firstWord.toUpperCase().replace(/[^A-Z]/g, '');
}

/**
 * Format a Date object as DDMMYYYY.
 * @param {Date|string} dob
 * @returns {string}
 */
export function formatDOB(dob) {
  const date = new Date(dob);
  if (isNaN(date.getTime())) {
    throw new Error('Invalid date of birth');
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  return `${day}${month}${year}`;
}

/**
 * Generate the default password for a student.
 * @param {string} name - Full name of the student
 * @param {Date|string} dob - Date of birth
 * @returns {string}
 */
export function generateStudentPassword(name, dob) {
  return normalizeFirstName(name) + formatDOB(dob);
}

/**
 * Generate the default password for a teacher.
 * @param {string} name - Full name of the teacher
 * @param {Date|string} dob - Date of birth
 * @returns {string}
 */
export function generateTeacherPassword(name, dob) {
  return normalizeFirstName(name) + formatDOB(dob);
}

/**
 * Generate the default password for a parent.
 * @param {string} parentName - Full name of the parent
 * @param {string} childName - Full name of the first linked child
 * @returns {string}
 */
export function generateParentPassword(parentName, childName) {
  return normalizeFirstName(parentName) + normalizeFirstName(childName);
}

/**
 * Check if a new password matches the default password pattern.
 * Returns true if the password equals what the default would be.
 */
export function isDefaultPasswordPattern(password, role, { name, dob, parentName, childName } = {}) {
  try {
    let defaultPwd;
    if (role === 'student') {
      defaultPwd = generateStudentPassword(name, dob);
    } else if (role === 'teacher') {
      defaultPwd = generateTeacherPassword(name, dob);
    } else if (role === 'parent') {
      defaultPwd = generateParentPassword(parentName || name, childName);
    } else {
      return false;
    }
    return password === defaultPwd;
  } catch {
    return false;
  }
}
