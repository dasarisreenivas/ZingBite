export const digitsOnly = (value) => String(value || '').replace(/\D/g, '');

export const normalizeMobile = (value) => digitsOnly(value).slice(0, 10);
export const normalizeAadhaar = (value) => digitsOnly(value).slice(0, 12);
export const normalizeFssaiLicense = (value) => digitsOnly(value).slice(0, 14);
export const normalizeGstin = (value) => String(value || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15);

export const isTenDigitMobile = (value) => /^\d{10}$/.test(String(value || ''));
export const isTwelveDigitAadhaar = (value) => /^\d{12}$/.test(String(value || ''));
export const isFssaiLicenseNumber = (value) => /^\d{14}$/.test(String(value || ''));
export const isGstin = (value) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(value || ''));

export const isResumeFile = (file) => {
  if (!file) return false;
  return /\.(pdf|doc|docx)$/i.test(file.name || '') && file.size > 0 && file.size <= 5 * 1024 * 1024;
};

export const validateCareerApplication = ({ name, email, phone, resumeFile }) => {
  if (!String(name || '').trim() || !String(email || '').trim() || !String(phone || '').trim()) {
    return 'Please fill out all required fields.';
  }
  if (!isTenDigitMobile(phone)) return 'Mobile number must be exactly 10 digits.';
  if (!isResumeFile(resumeFile)) return 'Upload a resume file as PDF, DOC, or DOCX under 5 MB.';
  return '';
};

export const validatePartnerApplication = (form) => {
  const required = [form.restName, form.owner, form.email, form.phone, form.city, form.cuisine, form.address, form.licenseNo, form.aadhaarNo, form.gstNo];
  if (required.some((value) => !String(value || '').trim())) return 'Please fill out all required onboarding fields.';
  if (!isTenDigitMobile(form.phone)) return 'Mobile number must be exactly 10 digits.';
  if (!isFssaiLicenseNumber(form.licenseNo)) return 'FSSAI license number must be exactly 14 digits.';
  if (!isTwelveDigitAadhaar(form.aadhaarNo)) return 'Aadhaar number must be exactly 12 digits.';
  if (!isGstin(form.gstNo)) return 'GSTIN must be a valid 15-character GST number.';
  return '';
};

export const validateRiderApplication = ({ name, city, vehicle, phone }) => {
  if (!String(name || '').trim() || !String(city || '').trim() || !String(vehicle || '').trim() || !String(phone || '').trim()) {
    return 'Please fill out all required rider fields.';
  }
  if (!isTenDigitMobile(phone)) return 'Mobile number must be exactly 10 digits.';
  return '';
};
