'use strict';

const button = document.querySelector('button');
button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
    button.hidden = true;
    document.querySelector('[role="status"]').textContent = 'Access granted. Close this tab and press the mic beside your answer.';
  } catch {
    document.querySelector('[role="status"]').textContent = 'Check your browser’s microphone settings for Recall and try again.';
    button.disabled = false;
  }
});
