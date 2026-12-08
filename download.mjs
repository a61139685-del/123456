const save = document.getElementById('save-zip');
const status = document.getElementById('download-status');
let readyURL;

function offerSave() {
  const link = document.createElement('a');
  link.href = readyURL;
  link.download = 'Face-Quest.zip';
  document.body.append(link);
  link.click();
  link.remove();
}

save.addEventListener('click', async () => {
  delete status.dataset.error;
  if (readyURL) {
    offerSave();
    return;
  }
  save.disabled = true;
  status.textContent = '正在準備下載…';

  try {
    const response = await fetch('./download/face-quest.zip', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.blob();
    const signature = new Uint8Array(await data.slice(0, 4).arrayBuffer());
    if (signature.join(',') !== '80,75,3,4') throw new Error('Invalid ZIP');
    readyURL = URL.createObjectURL(data);
    offerSave();
    save.textContent = '再儲存一次 ↓';
    status.textContent = '請查看瀏覽器的下載清單。沒有出現時，可再按一次儲存。';
  } catch {
    status.dataset.error = 'true';
    status.textContent = '下載中斷。請重新整理此頁後再試。';
  } finally {
    save.disabled = false;
  }
});

window.addEventListener('pagehide', () => {
  if (readyURL) URL.revokeObjectURL(readyURL);
  readyURL = undefined;
});
