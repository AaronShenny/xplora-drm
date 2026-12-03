import { useQueryClient } from "@tanstack/react-query";
import { useGetScreenroomAdmin, getGetScreenroomAdminQueryKey } from "@workspace/api-client-react";

export function useDashboard() {
  return useGetScreenroomAdmin({ query: { queryKey: getGetScreenroomAdminQueryKey(), refetchInterval: 5000 } });
}

export function useRefreshDashboard() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: getGetScreenroomAdminQueryKey() });
}
