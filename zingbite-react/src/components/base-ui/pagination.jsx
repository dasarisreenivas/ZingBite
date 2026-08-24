import { forwardRef } from 'react';
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';

function cx(...classes) {
  return classes.filter(Boolean).join(' ');
}

const Pagination = ({ className, ...props }) => (
  <nav
    role="navigation"
    aria-label="pagination"
    className={cx('zb-pagination-nav', className)}
    {...props}
  />
);
Pagination.displayName = 'Pagination';

const PaginationContent = forwardRef(({ className, ...props }, ref) => (
  <ul
    ref={ref}
    className={cx('zb-pagination-content', className)}
    {...props}
  />
));
PaginationContent.displayName = 'PaginationContent';

const PaginationItem = forwardRef(({ className, ...props }, ref) => (
  <li ref={ref} className={cx('zb-pagination-item', className)} {...props} />
));
PaginationItem.displayName = 'PaginationItem';

const PaginationLink = ({
  className,
  isActive,
  children,
  onClick,
  disabled,
  ...props
}) => (
  <button
    type="button"
    aria-current={isActive ? 'page' : undefined}
    onClick={onClick}
    disabled={disabled}
    className={cx(
      'zb-pagination-link',
      isActive ? 'zb-pagination-active is-active' : 'zb-pagination-inactive',
      className
    )}
    {...props}
  >
    {children}
  </button>
);
PaginationLink.displayName = 'PaginationLink';

const PaginationPrevious = ({
  className,
  text = 'Prev',
  onClick,
  disabled,
  ...props
}) => (
  <button
    type="button"
    aria-label="Go to previous page"
    onClick={onClick}
    disabled={disabled}
    className={cx('zb-pagination-btn zb-pagination-prev', disabled && 'is-disabled', className)}
    {...props}
  >
    <ChevronLeft size={15} />
    {text && <span>{text}</span>}
  </button>
);
PaginationPrevious.displayName = 'PaginationPrevious';

const PaginationNext = ({
  className,
  text = 'Next',
  onClick,
  disabled,
  ...props
}) => (
  <button
    type="button"
    aria-label="Go to next page"
    onClick={onClick}
    disabled={disabled}
    className={cx('zb-pagination-btn zb-pagination-next', disabled && 'is-disabled', className)}
    {...props}
  >
    {text && <span>{text}</span>}
    <ChevronRight size={15} />
  </button>
);
PaginationNext.displayName = 'PaginationNext';

const PaginationEllipsis = ({
  className,
  ...props
}) => (
  <span
    aria-hidden
    className={cx('zb-pagination-ellipsis', className)}
    {...props}
  >
    <MoreHorizontal size={15} />
    <span className="sr-only">More pages</span>
  </span>
);
PaginationEllipsis.displayName = 'PaginationEllipsis';

export {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  PaginationEllipsis
};
