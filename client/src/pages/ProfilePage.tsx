import { useQuery } from "@tanstack/react-query";
import { profileApi } from "../api/profile";
import { useAuth } from "../features/auth/AuthContext";
import { queryKeys, STALE_TIME } from "../lib/query";
import { errorMessage } from "../shared/errors";
import { Button, ErrorState, LoadingState, PageHeader } from "../shared/ui";
import { Icon } from "../shared/icons";
import { EditCarForm } from "../features/profile/EditCarForm";
import { EditNameForm } from "../features/profile/EditNameForm";

export function ProfilePage() {
  const { logout } = useAuth();

  const query = useQuery({
    queryKey: queryKeys.me,
    queryFn: profileApi.getMe,
    staleTime: STALE_TIME.profile,
  });

  if (query.isLoading) {
    return (
      <section className="page">
        <PageHeader title="Profile" />
        <LoadingState label="Loading profile…" />
      </section>
    );
  }

  if (query.isError || !query.data) {
    return (
      <section className="page">
        <PageHeader title="Profile" />
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
          retryLabel="Retry"
        />
      </section>
    );
  }

  const user = query.data.user;
  const carName = user.car?.name ?? "—";

  return (
    <section className="page stack">
      <header className="profile-header">
        <span className="profile-avatar"><Icon name="profile" /></span>
        <div style={{ minWidth: 0 }}>
          <h1 className="page__title">{user.name}</h1>
          <p className="muted">{user.car ? `${user.car.name} • ${user.role}` : user.role}</p>
        </div>
        <Button variant="ghost" icon="logout" onClick={() => void logout()}>
          Logout
        </Button>
      </header>

      <div className="keyvalue">
        <div className="keyvalue__row"><span className="keyvalue__label">Email</span><span className="keyvalue__value">{user.email}</span></div>
        <div className="keyvalue__row"><span className="keyvalue__label">Role</span><span className="keyvalue__value">{user.role}</span></div>
      </div>

      <section className="vehicle-card">
        <span className="vehicle-icon"><Icon name="car" /></span>
        <div style={{ minWidth: 0 }}>
          <h4 style={{ margin: 0 }}>Your car</h4>
          <p className="muted" style={{ margin: 0 }}>{carName}</p>
        </div>
      </section>

      <EditNameForm currentName={user.name} />

      {user.car && <EditCarForm currentCar={user.car} currentUser={user} />}
    </section>
  );
}
