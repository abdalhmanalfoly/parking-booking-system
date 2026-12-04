import { Icon } from "../../shared/icons";

interface PagerProps {
  page: number;
  pageCount: number;
  total: number;
  onPage: (page: number) => void;
  label: string;
}

/** Prev / "x / y" / Next pager used by every admin list table. */
export function Pager({ page, pageCount, total, onPage, label }: PagerProps) {
  return (
    <nav className="pager" aria-label={label}>
      <button type="button" className="btn btn--ghost" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <Icon name="back" />
      </button>
      <span className="num muted">{page} / {pageCount} · {total} total</span>
      <button type="button" className="btn btn--ghost" disabled={page >= pageCount} onClick={() => onPage(page + 1)} aria-label="Next page">
        <Icon name="chevron" />
      </button>
    </nav>
  );
}