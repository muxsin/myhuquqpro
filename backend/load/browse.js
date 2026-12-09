import { sleep } from 'k6';
import { browseFlow } from './lib/flows.js';

export const options = {
  vus: 100,
  duration: '5m',
  thresholds: {
    http_req_failed: ['rate==0'],
    http_req_duration: ['p(95)<200'],
  },
};

export default function () {
  browseFlow();
  sleep(1);
}
