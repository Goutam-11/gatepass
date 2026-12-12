import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../api/client";
import { bookingsApi } from "../../api/bookings";
import { bookingKeys } from "./queryKeys";

export type RowError = { bookingId: string; message: string };

/**
 * §5.8/§7.3's cancel flow in one hook: one request at a time, the failure copy
 * owned here, and a refetch after any answer that changed what the list says.
 * The request is asynchronous so the confirmation dialog can keep itself open
 * until the outcome is known and close only on success.
 */
export function useCancelBooking() {
  const queryClient = useQueryClient();
  const [rowError, setRowError] = useState<RowError | null>(null);

  const refetch = useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bookingKeys.all }),
        // A cancellation restores seats; the organizer console must see that.
        queryClient.invalidateQueries({ queryKey: ["my-events"] }),
      ]),
    [queryClient],
  );

  const mutation = useMutation({
    mutationFn: (bookingId: string) => bookingsApi.cancel(bookingId),
    onSuccess: () => {
      setRowError(null);
      return refetch();
    },
    onError: (error: unknown, bookingId: string) => {
      // §5.8: every cause — already cancelled, started, not yours, unknown —
      // arrives as one 409, so the copy stays honest and never echoes the server.
      if (error instanceof ApiError && error.code === "NOT_CANCELLABLE") {
        setRowError({ bookingId, message: "This booking can no longer be cancelled." });
        void refetch();
        return;
      }

      setRowError({ bookingId, message: "Something went wrong. Try again." });
    },
  });

  const { mutateAsync, isPending, variables } = mutation;

  const cancelAsync = useCallback(
    (bookingId: string) => {
      setRowError(null);
      return mutateAsync(bookingId);
    },
    [mutateAsync],
  );

  /** Opening a fresh confirmation must not inherit the last failure's words. */
  const clearError = useCallback(() => setRowError(null), []);

  const errorFor = useCallback(
    (bookingId: string): string | null =>
      rowError !== null && rowError.bookingId === bookingId ? rowError.message : null,
    [rowError],
  );

  return {
    cancelAsync,
    clearError,
    cancellingId: isPending ? variables : null,
    errorFor,
  };
}
