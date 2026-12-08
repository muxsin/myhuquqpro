import { randomInt } from 'node:crypto';
import { CERTIFICATE_CODE_ALPHABET } from '../../core/config/constants.js';

const GROUP_LENGTH = 4;

function generateGroup(): string {
  let result = '';
  for (let i = 0; i < GROUP_LENGTH; i += 1) {
    result += CERTIFICATE_CODE_ALPHABET[randomInt(CERTIFICATE_CODE_ALPHABET.length)] ?? '';
  }
  return result;
}

export function generateCertificateCode(): string {
  return `MHP-${generateGroup()}-${generateGroup()}`;
}
