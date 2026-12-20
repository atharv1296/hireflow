import axios from 'axios';

const TOKEN_KEY = 'hireflow_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 25000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    if (status === 401 && !url.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('hireflow:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export const getErrorMessage = (error, fallback = 'Something went wrong') => {
  const data = error?.response?.data;
  if (data?.details?.length) {
    return data.details.map((d) => d.message).join(', ');
  }
  return data?.message || error?.message || fallback;
};

export const openCandidateResume = async (candidateId, candidateName = 'resume', download = false) => {
  const res = await api.get(`/candidates/${candidateId}/resume${download ? '?download=1' : ''}`, {
    responseType: 'blob',
  });
  const blob = new Blob([res.data], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  if (download) {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${candidateName.replace(/[^\w.-]+/g, '_')}-resume.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } else {
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
  }

  setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
};

export { TOKEN_KEY };
export default api;
