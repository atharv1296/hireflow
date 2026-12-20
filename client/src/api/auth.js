import api from './axios';

export const loginEmployee = (credentials) => api.post('/auth/login', credentials);
export const logoutEmployee = () => api.post('/auth/logout');
export const getCurrentEmployee = () => api.get('/auth/me');
export const updateEmployeeProfile = (payload) => api.put('/auth/me', payload);
export const changeEmployeePassword = (payload) => api.put('/auth/password', payload);
export const forgotPassword = (email) => api.post('/auth/forgot-password', { email });
export const resetPassword = (payload) => api.post('/auth/reset-password', payload);
export const acceptEmployeeInvite = (payload) => api.post('/auth/accept-invite', payload);
