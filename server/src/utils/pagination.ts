export interface PaginationMeta {
  currentPage: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export function buildPaginationMeta(
  totalItems: number,
  currentPage: number,
  limit: number,
): PaginationMeta {
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

  return {
    currentPage,
    limit,
    totalItems,
    totalPages,
    hasNextPage: currentPage * limit < totalItems,
    hasPrevPage: currentPage > 1,
  };
}
