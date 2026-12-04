import { Link } from "react-router-dom";
import { Icon } from "../../shared/icons";
import type { Location } from "../../shared/types";
import { locationDetailsPath } from "./locationDetailsPath";

/** Shared prominent notice: locations/coordinates are demo data, not verified real facilities. */
export const DEMO_DATA_NOTICE =
  "Demonstration data: locations and coordinates are demo data, not verified real facilities.";

/**
 * One parking location as a data-table row: name/code, address, available/occupied/closed counts,
 * total capacity, an availability bar and a link to the details page. Rendered inside
 * `<LocationsTable>`; on narrow screens the row collapses into a labelled list (CSS, data-label).
 */
export function LocationRow({ location }: { location: Location }) {
  const counts = location.spaceCounts ?? { AVAILABLE: 0, OCCUPIED: 0, CLOSED: 0 };
  const available = counts.AVAILABLE ?? 0;
  const occupied = counts.OCCUPIED ?? 0;
  const closed = counts.CLOSED ?? 0;
  const total = location.total ?? available + occupied + closed;

  return (
    <tr aria-label={location.name}>
      <td data-label="Location">
        <span className="cell-title">{location.name}</span>
        <span className="cell-sub">{location.code}</span>
      </td>
      <td data-label="Address">{location.address}</td>
      <td data-label="Available" className="is-num cell-ok">{available}</td>
      <td data-label="Occupied" className="is-num cell-busy">{occupied}</td>
      <td data-label="Closed" className="is-num cell-closed">{closed}</td>
      <td data-label="Capacity" className="is-num">{total}</td>
      <td data-label="Availability" className="cell-meter">
        {total > 0 && (
          <div className="location-card__meter" aria-hidden="true">
            <span className="m-ok" style={{ flexGrow: available }} />
            <span className="m-busy" style={{ flexGrow: occupied }} />
            <span className="m-closed" style={{ flexGrow: closed }} />
          </div>
        )}
      </td>
      <td className="cell-action">
        <Link className="btn btn--primary btn--sm" to={locationDetailsPath(location.id)}>
          View spaces <Icon name="chevron" />
        </Link>
      </td>
    </tr>
  );
}

/** Table shell shared by the locations list. */
export function LocationsTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="table-wrap">
      <table className="data-table" aria-label="Parking locations list">
        <thead>
          <tr>
            <th scope="col">Location</th>
            <th scope="col">Address</th>
            <th scope="col" className="is-num">Available</th>
            <th scope="col" className="is-num">Occupied</th>
            <th scope="col" className="is-num">Closed</th>
            <th scope="col" className="is-num">Capacity</th>
            <th scope="col">Availability</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
