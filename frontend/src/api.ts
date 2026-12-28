export const API = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export const allowLocalVoice = import.meta.env.VITE_ENABLE_LOCAL_WHISPER === "true" ||
 (import.meta.env.DEV && import.meta.env.VITE_ENABLE_LOCAL_WHISPER !== "false");

export async function apiFetch(url:string,init:RequestInit={}){
 const headers=new Headers(init.headers);const token=sessionStorage.getItem("datapilot-token");if(token)headers.set("Authorization","Bearer "+token);
 return fetch(url,{...init,headers});
}
