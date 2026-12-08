'use client';

import { useQuery } from '@tanstack/react-query';
import { getMyCertificates } from '../api/certificate-api';
import { certificateKeys } from '../model/query-keys';
import type { MyCertificatesResponse } from '../model/schemas';

export type UseMyCertificatesOptions = {
  enabled?: boolean | undefined;
};

export function useMyCertificates(options?: UseMyCertificatesOptions) {
  const query = useQuery<MyCertificatesResponse>({
    queryKey: certificateKeys.mine(),
    queryFn: ({ signal }) => getMyCertificates({ signal }),
    enabled: options?.enabled ?? true,
  });

  return {
    ...query,
    items: query.data?.items ?? [],
  };
}
