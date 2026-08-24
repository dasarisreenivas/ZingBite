import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  PaginationEllipsis
} from '@/components/base-ui/pagination';

const defaultPages = [1, 2, 3];

function getPaginationRange(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages = [];
  const showLeftEllipsis = currentPage > 4;
  const showRightEllipsis = currentPage < totalPages - 3;

  if (!showLeftEllipsis && showRightEllipsis) {
    for (let i = 1; i <= 5; i++) pages.push(i);
    pages.push('ellipsis-right');
    pages.push(totalPages);
  } else if (showLeftEllipsis && !showRightEllipsis) {
    pages.push(1);
    pages.push('ellipsis-left');
    for (let i = totalPages - 4; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    pages.push('ellipsis-left');
    for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i);
    pages.push('ellipsis-right');
    pages.push(totalPages);
  }

  return pages;
}

const Pagination6 = ({
  page,
  currentPage,
  totalPages,
  onPageChange,
  className = ''
}) => {
  const activePage = page ?? currentPage ?? 2;
  const isControlled = totalPages !== undefined && onPageChange !== undefined;

  let pagesList = defaultPages;
  if (isControlled) {
    if (totalPages <= 0) return null;
    pagesList = getPaginationRange(activePage, totalPages);
  }

  const handlePrev = (e) => {
    e?.preventDefault?.();
    if (isControlled && activePage > 1) {
      onPageChange(activePage - 1);
    }
  };

  const handleNext = (e) => {
    e?.preventDefault?.();
    if (isControlled && activePage < totalPages) {
      onPageChange(activePage + 1);
    }
  };

  const handlePageClick = (e, p) => {
    e?.preventDefault?.();
    if (isControlled && p !== activePage) {
      onPageChange(p);
    }
  };

  return (
    <Pagination className={className}>
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious
            onClick={handlePrev}
            disabled={isControlled && activePage <= 1}
            text="Prev"
          />
        </PaginationItem>
        {pagesList.map((item, index) => {
          if (typeof item === 'string' && item.startsWith('ellipsis')) {
            return (
              <PaginationItem key={`${item}-${index}`}>
                <PaginationEllipsis />
              </PaginationItem>
            );
          }

          const p = item;
          const isActive = isControlled ? p === activePage : p === 2;
          return (
            <PaginationItem key={p}>
              <PaginationLink
                onClick={(e) => handlePageClick(e, p)}
                isActive={isActive}
              >
                {p}
              </PaginationLink>
            </PaginationItem>
          );
        })}
        <PaginationItem>
          <PaginationNext
            onClick={handleNext}
            disabled={isControlled && activePage >= totalPages}
            text="Next"
          />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
};

export default Pagination6;
