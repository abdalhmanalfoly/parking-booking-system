import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { profileApi } from "../../api/profile";
import { useAuth } from "../auth/AuthContext";
import { queryKeys } from "../../lib/query";
import { errorMessage } from "../../shared/errors";
import { Button, TextField } from "../../shared/ui";
import type { ProfileUser } from "../../shared/types";

/** Separate labelled form: edit the account name only (PATCH /users/me). */
export function EditNameForm({ currentName }: { currentName: string }) {
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();
  const [name, setName] = useState(currentName);

  // Keep the field in sync when the server returns a normalised/side-effected name.
  useEffect(() => {
    setName(currentName);
  }, [currentName]);

  const mutation = useMutation({
    mutationFn: (nextName: string) => profileApi.updateName(nextName),
    onSuccess: async ({ user: updatedUser }: { user: ProfileUser }) => {
      // Update after the server responds; never optimistically.
      queryClient.setQueryData(queryKeys.me, { user: updatedUser });
      updateUser(updatedUser);
      setName(updatedUser.name);
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      await queryClient.invalidateQueries({ queryKey: queryKeys.car });
    },
  });

  const trimmed = name.trim();
  const unchanged = trimmed === currentName.trim();

  return (
    <form
      className="card stack"
      aria-label="Edit name"
      onSubmit={(event) => {
        event.preventDefault();
        if (!trimmed || unchanged || mutation.isPending) return;
        mutation.mutate(trimmed);
      }}
    >
      <h2>Edit name</h2>
      <TextField
        label="Name"
        name="name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={120}
        disabled={mutation.isPending}
        error={mutation.isError ? errorMessage(mutation.error) : undefined}
      />
      <Button type="submit" disabled={mutation.isPending || !trimmed || unchanged}>
        {mutation.isPending ? "Saving…" : "Save name"}
      </Button>
    </form>
  );
}
