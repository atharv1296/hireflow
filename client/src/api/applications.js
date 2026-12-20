import api from './axios';

export const parsePublicResume = (formData) => api.post('/public/parse-resume', formData);
export const submitPublicApplication = (formData) => api.post('/public/apply', formData);
export const verifyCandidateEmail = (token) => api.post('/public/verify-email', { token });
export const resendVerificationEmail = (payload) => api.post('/public/resend-verification', payload);
export const getPublicOfferDocument = (id, token) =>
  api.get(`/public/offers/${id}`, { params: { token } });

export const submitContactInquiry = (payload) => api.post('/public/contact', payload);
export const getContactInquiries = (params = {}) => api.get('/inquiries', { params });
export const updateInquiryStatus = (id, status) => api.patch(`/inquiries/${id}/status`, { status });
