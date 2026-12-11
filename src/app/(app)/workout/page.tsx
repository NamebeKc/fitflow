// src/app/(app)/workout/page.tsx
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { WorkoutScreen } from "@/components/workout/WorkoutScreen";

/**
 * Workout tab route.
 *
 * WorkoutScreen reads `?tab`, `?date` and `?build` with useSearchParams,
 * which must sit under a Suspense boundary or the production build
 * fails (Next's missing-suspense-with-csr-bailout). The fallback is the
 * page header only; WorkoutScreen renders its own skeleton for data.
 */
export default function WorkoutPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6" aria-busy>
          <div>
            <Skeleton className="h-3 w-16 rounded bg-paper-sunken" />
            <Skeleton className="mt-3 h-8 w-36 rounded bg-paper-sunken" />
          </div>
          <Skeleton className="h-10 w-full rounded-md bg-paper-sunken sm:w-80" />
        </div>
      }
    >
      <WorkoutScreen />
    </Suspense>
  );
}
