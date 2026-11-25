import React from "react";

// This component receives the current page, total pages and page-change function.
function Pagination({ currentPage, totalPages, onPageChange }) {
  // Do not display pagination if there is only one page or no pages.
  if (totalPages <= 1) {
    return null;
  }

  return (
    // Main container for all pagination buttons.
    <div className="pagination">
      {/* Previous button moves back one page. */}
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        aria-label="Go to previous page"
      >
        Previous
      </button>

      {/* Generate one numbered button for every available page. */}
      {Array.from({ length: totalPages }, (_, index) => index + 1).map(
        (page) => (
          <button
            type="button"
            key={page}
            onClick={() => onPageChange(page)}
            // Highlight the button belonging to the current page.
            className={currentPage === page ? "active" : ""}
            aria-current={currentPage === page ? "page" : undefined}
            aria-label={`Go to page ${page}`}
          >
            {page}
          </button>
        ),
      )}

      {/* Next button moves forward one page. */}
      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        aria-label="Go to next page"
      >
        Next
      </button>
    </div>
  );
}

// Allow other components to import and reuse this pagination component.
export default Pagination;
