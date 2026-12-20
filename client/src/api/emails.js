import api from './axios';

export const getEmailStats = () => api.get('/emails/stats');
export const getEmailLogs = (params = {}) => api.get('/emails', { params });
export const getEmailLogById = (id) => api.get(`/emails/${id}`);
export const retryEmail = (id) => api.post(`/emails/${id}/retry`);
export const retryFailedEmails = () => api.post('/emails/retry-failed');
