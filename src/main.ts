const canvas = document.createElement('canvas');
const gl = canvas.getContext('webgl2');
const status = document.querySelector<HTMLParagraphElement>('#status');
if (status) status.textContent = gl ? 'Deployment ready · WebGL 2 available' : 'Deployment ready · WebGL 2 unavailable';
gl?.getExtension('WEBGL_lose_context')?.loseContext();
