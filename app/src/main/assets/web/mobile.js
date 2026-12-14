// common.js'den sonra: mobilde Roblox oturumu yok, kendi hesabin ayarlardaki kullanici adindan gelir
rbxMyId = () => Promise.resolve(+rbxGetSettings().myId || null);

// Roblox linkleri uygulamada (ya da tarayicida) acilsin
const rbxOpen = (url) => (window.Native ? Native.openUrl(url) : window.open(url));
const rbxJoinUrl = (placeId, jobId) => `roblox://experiences/start?placeId=${placeId}` + (jobId ? `&gameInstanceId=${jobId}` : "");
const rbxCopy = (text) => {
  if (window.Native) Native.copy(text);
  else navigator.clipboard?.writeText(text);
};
const rbxNotify = (text) => (window.Native ? Native.toast(text) : rbxToast(text));
