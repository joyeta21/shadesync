self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'ShadeSync Alert', body: 'Heat risk update.' };
  event.waitUntil(
    self.registration.showNotification(data.title || 'ShadeSync Alert', {
      body: data.body || '',
      icon: '/favicon.ico',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/location-monitor'));
});
