import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { profileApi } from "../../api/profile";
import { useAuth } from "../auth/AuthContext";
import { queryKeys } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { Button, TextField } from "../../shared/ui";
import type { Car, ProfileUser } from "../../shared/types";

/** Separate labelled form: rename the single car only (PATCH /cars/me). */
export function EditCarForm({ currentCar, currentUser }: { currentCar: Car; currentUser: ProfileUser }) {
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();
  const [name, setName] = useState(currentCar.name);

  // Keep the field in sync when the server returns a normalised/side-effected name.
  useEffect(() => {
    setName(currentCar.name);
  }, [currentCar.name]);

  const mutation = useMutation({
    mutationFn: (nextName: string) => profileApi.renameCar(nextName),
    onSuccess: async ({ car }: { car: Car }) => {
      // Update after the server responds; never optimistically.
      const updatedUser: ProfileUser = { ...currentUser, car };
      queryClient.setQueryData(queryKeys.me, { user: updatedUser });
      updateUser(updatedUser);
      setName(car.name);
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      await queryClient.invalidateQueries({ queryKey: queryKeys.car });
    },
  });

  const trimmed = name.trim();
  const unchanged = trimmed === currentCar.name.trim();

  return (
    <form
      className="card stack"
      aria-label="Edit car name"
      onSubmit={(event) => {
        event.preventDefault();
        if (!trimmed || unchanged || mutation.isPending) return;
        mutation.mutate(trimmed);
      }}
    >
      <h2>Edit car name</h2>
      <TextField
        label="Car name"
        name="carName"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={120}
        disabled={mutation.isPending}
        error={mutation.isError ? errorMessage(mutation.error) : undefined}
      />
      <Button type="submit" disabled={mutation.isPending || !trimmed || unchanged}>
        {mutation.isPending ? "Saving…" : "Save car name"}
      </Button>
    </form>
  );
}
