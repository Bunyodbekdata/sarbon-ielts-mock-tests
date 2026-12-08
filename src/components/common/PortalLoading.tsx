import React from "react";
import { Skeleton } from "@/components/ui/skeleton";

export function PortalLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-24 w-full rounded-[14px]" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Skeleton className="h-28 rounded-[14px]" />
        <Skeleton className="h-28 rounded-[14px]" />
        <Skeleton className="h-28 rounded-[14px]" />
        <Skeleton className="h-28 rounded-[14px]" />
      </div>
      <Skeleton className="h-64 w-full rounded-[14px]" />
    </div>
  );
}
