/// <reference lib="webworker" />
import { activeDomain, translate } from '../activeDomain';
import type { DesignViewRequest } from './designView';
import { computeDesignView } from './designView';

/**
 * Räknar delarna, reglerna och kristyren vid sidan av, så att fälten och
 * 3D-vyn svarar direkt när man ändrar ett mått. Bara den senaste begäran räknas.
 */
let latestId = 0;

const yieldToMessages = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

self.onmessage = (event: MessageEvent<DesignViewRequest>) => {
  const request = event.data;
  latestId = request.id;
  void (async () => {
    // Väntar ett varv, så att en begäran som kommer direkt efter tar över.
    await yieldToMessages();
    if (latestId !== request.id) return;
    const result = computeDesignView(request, activeDomain, translate);
    // Randens listor lämnas över i stället för att kopieras.
    const buffers = result.bead ? [result.bead.positions.buffer, result.bead.normals.buffer, result.bead.indices.buffer] : [];
    self.postMessage(result, buffers);
  })();
};
