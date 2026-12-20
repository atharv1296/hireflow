import api from './axios';

export const getPublicJobs = (params = {}) => api.get('/public/jobs', { params });
export const getPublicJobById = (id) => api.get(`/public/jobs/${id}`);
