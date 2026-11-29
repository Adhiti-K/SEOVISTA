import axios from 'axios';
const api=axios.create({baseURL:'/api'});
api.interceptors.request.use(c=>{const t=localStorage.getItem('token');if(t)c.headers.Authorization='Bearer '+t;return c;});
export const call=async(p)=>{try{return (await p).data.data;}catch(e){throw new Error(e.response?.data?.message||'Network error');}};
export default api;
