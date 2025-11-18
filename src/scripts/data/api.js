import CONFIG from '../config';

const ENDPOINTS = {
  LIST: `${CONFIG.BASE_URL}/stories`,
  ADD_AUTH: `${CONFIG.BASE_URL}/stories`,
  ADD_GUEST: `${CONFIG.BASE_URL}/stories/guest`,
  REGISTER: `${CONFIG.BASE_URL}/register`,
  LOGIN: `${CONFIG.BASE_URL}/login`,
};

export async function getStories({ page, size, location } = {}) {
  const params = new URLSearchParams();
  if (page != null) params.set('page', page);
  if (size != null) params.set('size', size);
  if (location != null) params.set('location', location);
  const token = localStorage.getItem('token');
  const response = await fetch(`${ENDPOINTS.LIST}${params.toString() ? `?${params.toString()}` : ''}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  return await response.json();
}

export async function addStory({ description, photo, lat, lon }) {
  const formData = new FormData();
  formData.append('description', description);
  formData.append('photo', photo);
  formData.append('lat', lat);
  formData.append('lon', lon);

  const token = localStorage.getItem('token');
  const url = token ? ENDPOINTS.ADD_AUTH : ENDPOINTS.ADD_GUEST;
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
  const response = await fetch(url, {
    method: 'POST',
    body: formData,
    headers,
  });
  
  return await response.json();
}

export async function registerUser({ name, email, password }) {
  const response = await fetch(ENDPOINTS.REGISTER, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name, email, password }),
  });
  
  return await response.json();
}

export async function loginUser({ email, password }) {
  const response = await fetch(ENDPOINTS.LOGIN, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  
  return await response.json();
}