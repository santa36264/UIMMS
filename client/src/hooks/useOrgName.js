import { useEffect, useState } from 'react';
import { getOrganizationName } from '../features/organizations/api';

export default function useOrgName(id) {
  const [name, setName] = useState(null);

  useEffect(() => {
    let alive = true;
    getOrganizationName(id).then((n) => {
      if (alive) setName(n);
    });
    return () => {
      alive = false;
    };
  }, [id]);

  return name;
}