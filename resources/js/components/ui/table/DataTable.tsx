import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../../context/LanguageContext';

export interface DataTableColumn<T> {
    key: string;
    header: React.ReactNode;
    render: (row: T, index: number) => React.ReactNode;
    align?: 'left' | 'center' | 'right';
    headerClassName?: string;
    cellClassName?: string;
    sortable?: boolean;
    sortValue?: (row: T) => string | number | null | undefined;
}

export interface DataTableProps<T> {
    data: T[] | undefined;
    columns: DataTableColumn<T>[];
    rowKey: (row: T, index: number) => string | number;
    /** True while initial/deferred data is loading (renders shimmer skeleton rows) */
    loading?: boolean;
    /** True while refreshing existing data in background (renders slim top progress bar) */
    refreshing?: boolean;
    /** Number of skeleton rows while loading */
    skeletonRows?: number;
    /** Enable built-in search input */
    searchable?: boolean;
    searchPlaceholder?: string;
    /** Extract searchable string from each row (or provide custom searchFilter) */
    searchableText?: (row: T) => string;
    searchFilter?: (row: T, query: string) => boolean;
    /** Optional controlled search value (if page also needs search state) */
    searchValue?: string;
    onSearchChange?: (val: string) => void;
    /** Per-page choices (0 = All) */
    perPageOptions?: number[];
    defaultPerPage?: number;
    /** Hide pagination bar (e.g. compact preview tables) */
    showPagination?: boolean;
    /** Optional card title & subtitle above toolbar */
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    /** Extra controls rendered beside the search box (filters, dropdowns, checkboxes) */
    toolbarLeft?: React.ReactNode;
    /** Extra controls rendered on the right of the toolbar (action buttons, sync, export) */
    toolbarRight?: React.ReactNode;
    /** Message shown when data is empty or search yields no match */
    emptyMessage?: React.ReactNode;
    emptySearchMessage?: React.ReactNode;
    /** Optional row click handler or custom row class */
    onRowClick?: (row: T) => void;
    rowClassName?: (row: T) => string;
    className?: string;
    compact?: boolean;
    /** Enable internal table scrolling with sticky header and draggable bottom resize handle (default: true) */
    resizableHeight?: boolean;
    /** Initial scrollable height in px when resizableHeight is true (default: 480) */
    defaultHeight?: number;
    /** Minimum height in px when dragging (default: 200) */
    minHeight?: number;
    /** Maximum height in px when dragging (default: 900) */
    maxHeight?: number;
    /** Optional localStorage key to remember the user's dragged height */
    storageKey?: string;
}

export function DataTable<T>({
    data,
    columns,
    rowKey,
    loading = false,
    refreshing = false,
    skeletonRows = 6,
    searchable = true,
    searchPlaceholder,
    searchableText,
    searchFilter,
    searchValue,
    onSearchChange,
    perPageOptions = [10, 25, 50, 100],
    defaultPerPage = 10,
    showPagination = true,
    title,
    subtitle,
    toolbarLeft,
    toolbarRight,
    emptyMessage,
    emptySearchMessage,
    onRowClick,
    rowClassName,
    className = '',
    compact = false,
    resizableHeight = true,
    defaultHeight = 480,
    minHeight = 200,
    maxHeight = 900,
    storageKey,
}: DataTableProps<T>) {
    const { tr, locale } = useLanguage();
    const isControlledSearch = searchValue !== undefined;
    const [internalSearch, setInternalSearch] = useState('');
    const activeSearch = isControlledSearch ? searchValue : internalSearch;
    const deferredSearch = useDeferredValue(activeSearch);

    const [perPage, setPerPage] = useState<number>(defaultPerPage);
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [sortKey, setSortKey] = useState<string | null>(null);
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

    // Draggable vertical scroll height state
    const [tableHeight, setTableHeight] = useState<number>(() => {
        if (storageKey && typeof window !== 'undefined') {
            const saved = Number(window.localStorage.getItem(storageKey));
            if (Number.isFinite(saved) && saved >= minHeight && saved <= maxHeight) {
                return saved;
            }
        }
        return defaultHeight;
    });
    const [isResizing, setIsResizing] = useState(false);
    const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);

    useEffect(() => {
        if (!isResizing) return;

        const prevCursor = document.body.style.cursor;
        const prevUserSelect = document.body.style.userSelect;
        document.body.style.cursor = 'ns-resize';
        document.body.style.userSelect = 'none';

        const updateHeight = (clientY: number) => {
            if (!dragRef.current) return;
            const delta = clientY - dragRef.current.startY;
            const next = Math.min(maxHeight, Math.max(minHeight, Math.round(dragRef.current.startHeight + delta)));
            setTableHeight(next);
        };

        const onMouseMove = (e: MouseEvent) => updateHeight(e.clientY);
        const onTouchMove = (e: TouchEvent) => {
            if (e.touches[0]) updateHeight(e.touches[0].clientY);
        };
        const onEnd = () => {
            setIsResizing(false);
            dragRef.current = null;
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onEnd);
        window.addEventListener('touchmove', onTouchMove, { passive: true });
        window.addEventListener('touchend', onEnd);

        return () => {
            document.body.style.cursor = prevCursor;
            document.body.style.userSelect = prevUserSelect;
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onEnd);
            window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('touchend', onEnd);
        };
    }, [isResizing, minHeight, maxHeight]);

    useEffect(() => {
        if (storageKey && typeof window !== 'undefined') {
            try {
                window.localStorage.setItem(storageKey, String(tableHeight));
            } catch {
                // Ignore storage quota errors
            }
        }
    }, [storageKey, tableHeight]);

    const startResizeMouse = (e: React.MouseEvent) => {
        e.preventDefault();
        dragRef.current = { startY: e.clientY, startHeight: tableHeight };
        setIsResizing(true);
    };

    const startResizeTouch = (e: React.TouchEvent) => {
        if (!e.touches[0]) return;
        dragRef.current = { startY: e.touches[0].clientY, startHeight: tableHeight };
        setIsResizing(true);
    };

    const resetHeight = () => {
        setTableHeight(defaultHeight);
    };

    const isLoading = loading || data === undefined;
    const rows = data ?? [];

    const handleSearchInput = (val: string) => {
        if (onSearchChange) {
            onSearchChange(val);
        }
        if (!isControlledSearch) {
            setInternalSearch(val);
        }
        setCurrentPage(1);
    };

    const handleSort = (col: DataTableColumn<T>) => {
        if (!col.sortable) return;
        if (sortKey === col.key) {
            if (sortDir === 'asc') {
                setSortDir('desc');
            } else {
                setSortKey(null);
                setSortDir('asc');
            }
        } else {
            setSortKey(col.key);
            setSortDir('asc');
        }
        setCurrentPage(1);
    };

    // 1. Filter rows by search query
    const filteredRows = useMemo(() => {
        const q = deferredSearch.trim().toLowerCase();
        if (!q || !searchable) return rows;

        if (searchFilter) {
            return rows.filter((r) => searchFilter(r, q));
        }
        if (searchableText) {
            return rows.filter((r) => searchableText(r).toLowerCase().includes(q));
        }

        // Generic fallback: match primitive string/number properties
        return rows.filter((r) => {
            if (typeof r !== 'object' || r === null) {
                return String(r).toLowerCase().includes(q);
            }
            return Object.values(r as Record<string, unknown>).some((val) => {
                if (val === null || val === undefined) return false;
                if (typeof val === 'string' || typeof val === 'number') {
                    return String(val).toLowerCase().includes(q);
                }
                return false;
            });
        });
    }, [rows, deferredSearch, searchable, searchFilter, searchableText]);

    // 2. Sort filtered rows if column sorting active
    const sortedRows = useMemo(() => {
        if (!sortKey) return filteredRows;
        const col = columns.find((c) => c.key === sortKey);
        if (!col || !col.sortable) return filteredRows;

        const copy = [...filteredRows];
        copy.sort((a, b) => {
            const va = col.sortValue
                ? col.sortValue(a)
                : (a as Record<string, unknown>)[col.key];
            const vb = col.sortValue
                ? col.sortValue(b)
                : (b as Record<string, unknown>)[col.key];

            if (va === vb) return 0;
            if (va === null || va === undefined) return 1;
            if (vb === null || vb === undefined) return -1;

            if (typeof va === 'number' && typeof vb === 'number') {
                return sortDir === 'asc' ? va - vb : vb - va;
            }
            const cmp = String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' });
            return sortDir === 'asc' ? cmp : -cmp;
        });
        return copy;
    }, [filteredRows, sortKey, sortDir, columns]);

    // 3. Paginate rows
    const totalItems = sortedRows.length;
    const effectivePerPage = perPage <= 0 ? Math.max(totalItems, 1) : perPage;
    const totalPages = Math.max(1, Math.ceil(totalItems / effectivePerPage));
    const safePage = Math.min(currentPage, totalPages);

    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [currentPage, totalPages]);

    const paginatedRows = useMemo(() => {
        if (!showPagination || perPage <= 0) return sortedRows;
        const start = (safePage - 1) * effectivePerPage;
        return sortedRows.slice(start, start + effectivePerPage);
    }, [sortedRows, showPagination, perPage, safePage, effectivePerPage]);

    const rangeStart = totalItems === 0 ? 0 : (safePage - 1) * effectivePerPage + 1;
    const rangeEnd = totalItems === 0 ? 0 : Math.min(safePage * effectivePerPage, totalItems);

    // Generate compact pagination button list with ellipsis
    const pageButtons = useMemo<(number | 'ellipsis')[]>(() => {
        if (totalPages <= 7) {
            return Array.from({ length: totalPages }, (_, i) => i + 1);
        }
        const pages: (number | 'ellipsis')[] = [1];
        if (safePage > 3) pages.push('ellipsis');
        const start = Math.max(2, safePage - 1);
        const end = Math.min(totalPages - 1, safePage + 1);
        for (let i = start; i <= end; i++) {
            pages.push(i);
        }
        if (safePage < totalPages - 2) pages.push('ellipsis');
        pages.push(totalPages);
        return pages;
    }, [safePage, totalPages]);

    const fmtLocale = locale === 'en' ? 'en-US' : 'id-ID';
    const hasToolbar = searchable || showPagination || toolbarLeft || toolbarRight || title || subtitle;

    const alignClass = (align?: 'left' | 'center' | 'right') =>
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

    const cellPadding = compact ? 'px-4 py-2.5' : 'px-4 py-3';

    return (
        <div
            className={`relative rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 overflow-hidden ${className}`}
        >
            {/* Slim top loading bar for background refreshes */}
            {(refreshing || (isLoading && rows.length > 0)) && (
                <div className="absolute top-0 left-0 right-0 h-0.5 bg-gray-100 dark:bg-gray-800 overflow-hidden z-10">
                    <div className="h-full w-1/3 bg-[#435ebe] animate-[pulse_1s_ease-in-out_infinite] rounded-full" />
                </div>
            )}

            {/* Header & Toolbar */}
            {hasToolbar && (
                <div className="px-4 py-3.5 border-b border-gray-200 dark:border-gray-800 space-y-3">
                    {(title || subtitle) && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                {title && (
                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                                        {title}
                                    </h3>
                                )}
                                {subtitle && (
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                        {subtitle}
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {(searchable || showPagination || toolbarLeft || toolbarRight) && (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            {/* Left: Per-page + Search + Custom Left Controls */}
                            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
                                {showPagination && (
                                    <div className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400 shrink-0">
                                        <span className="hidden sm:inline">{tr('Tampilkan', 'Show')}</span>
                                        <select
                                            value={perPage}
                                            onChange={(e) => {
                                                setPerPage(Number(e.target.value));
                                                setCurrentPage(1);
                                            }}
                                            aria-label={tr('Jumlah baris per halaman', 'Rows per page')}
                                            className="px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                        >
                                            {perPageOptions.map((opt) => (
                                                <option key={opt} value={opt}>
                                                    {opt <= 0 ? tr('Semua', 'All') : opt}
                                                </option>
                                            ))}
                                            <option value={0}>{tr('Semua', 'All')}</option>
                                        </select>
                                    </div>
                                )}

                                {searchable && (
                                    <div className="relative flex-1 min-w-[180px] max-w-xs">
                                        <svg
                                            className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                            stroke="currentColor"
                                            strokeWidth={2}
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                                            />
                                        </svg>
                                        <input
                                            type="text"
                                            value={activeSearch}
                                            onChange={(e) => handleSearchInput(e.target.value)}
                                            placeholder={searchPlaceholder || tr('Cari data...', 'Search...')}
                                            className="w-full pl-9 pr-8 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#435ebe]"
                                        />
                                        {activeSearch && (
                                            <button
                                                type="button"
                                                onClick={() => handleSearchInput('')}
                                                aria-label={tr('Hapus pencarian', 'Clear search')}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs"
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                )}

                                {toolbarLeft}
                            </div>

                            {/* Right: Custom Right Controls + Refresh indicator */}
                            {(toolbarRight || refreshing) && (
                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    {refreshing && (
                                        <span className="inline-flex items-center gap-1.5 text-xs text-[#435ebe] dark:text-blue-400 font-medium">
                                            <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                            </svg>
                                            {tr('Memuat...', 'Loading...')}
                                        </span>
                                    )}
                                    {toolbarRight}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Table Body (scrolls internally when resizableHeight is enabled) */}
            <div
                className={resizableHeight ? 'overflow-auto custom-scrollbar relative' : 'overflow-x-auto'}
                style={resizableHeight ? { height: `${tableHeight}px` } : undefined}
            >
                <table className="w-full text-sm text-left border-separate border-spacing-0">
                    <thead
                        className={`bg-gray-50 dark:bg-gray-800 ${
                            resizableHeight ? 'sticky top-0 z-10' : ''
                        }`}
                    >
                        <tr>
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    onClick={() => handleSort(col)}
                                    className={`${cellPadding} border-b border-gray-200 dark:border-gray-800 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap ${alignClass(col.align)} ${
                                        col.sortable
                                            ? 'cursor-pointer select-none hover:text-gray-900 dark:hover:text-white transition-colors'
                                            : ''
                                    } ${col.headerClassName ?? ''}`}
                                >
                                    <span className={`inline-flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : ''}`}>
                                        {col.header}
                                        {col.sortable && (
                                            <span className="text-[10px] text-gray-400">
                                                {sortKey === col.key ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                                            </span>
                                        )}
                                    </span>
                                </th>
                            ))}
                        </tr>
                    </thead>

                    <tbody>
                        {isLoading ? (
                            Array.from({ length: skeletonRows }).map((_, rIdx) => (
                                <tr key={`sk-${rIdx}`} className="animate-pulse">
                                    {columns.map((col, cIdx) => (
                                        <td key={col.key} className={`${cellPadding} border-b border-gray-100 dark:border-gray-800`}>
                                            <div
                                                className={`h-4 rounded bg-gray-200 dark:bg-gray-800 ${
                                                    cIdx === 0
                                                        ? 'w-36'
                                                        : cIdx === columns.length - 1
                                                        ? 'w-20 ml-auto'
                                                        : 'w-24'
                                                }`}
                                            />
                                        </td>
                                    ))}
                                </tr>
                            ))
                        ) : paginatedRows.length === 0 ? (
                            <tr>
                                <td colSpan={columns.length} className="px-4 py-12 text-center">
                                    <div className="flex flex-col items-center justify-center gap-1.5 text-gray-400 dark:text-gray-500">
                                        <svg className="w-8 h-8 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                                            />
                                        </svg>
                                        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                                            {deferredSearch.trim()
                                                ? emptySearchMessage ||
                                                  tr(
                                                      `Tidak ada data cocok dengan "${deferredSearch.trim()}".`,
                                                      `No records match "${deferredSearch.trim()}".`
                                                  )
                                                : emptyMessage || tr('Belum ada data ditemukan.', 'No records found.')}
                                        </p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            paginatedRows.map((row, idx) => {
                                const globalIdx = (safePage - 1) * effectivePerPage + idx;
                                return (
                                    <tr
                                        key={rowKey(row, globalIdx)}
                                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                                        className={`hover:bg-gray-50/80 dark:hover:bg-gray-800/40 transition-colors ${
                                            onRowClick ? 'cursor-pointer' : ''
                                        } ${rowClassName ? rowClassName(row) : ''}`}
                                    >
                                        {columns.map((col) => (
                                            <td
                                                key={col.key}
                                                className={`${cellPadding} border-b border-gray-100 dark:border-gray-800 ${alignClass(col.align)} ${col.cellClassName ?? ''}`}
                                            >
                                                {col.render(row, globalIdx)}
                                            </td>
                                        ))}
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* Draggable Height Resize Handle */}
            {resizableHeight && (
                <div
                    role="separator"
                    aria-orientation="horizontal"
                    aria-label={tr('Tarik untuk mengubah tinggi tabel', 'Drag to resize table height')}
                    onMouseDown={startResizeMouse}
                    onTouchStart={startResizeTouch}
                    onDoubleClick={resetHeight}
                    title={tr(
                        'Tarik ke atas/bawah untuk ubah tinggi tabel (klik 2x untuk reset)',
                        'Drag up/down to resize table height (double-click to reset)'
                    )}
                    className={`group relative h-3 flex items-center justify-center cursor-ns-resize select-none border-t transition-colors ${
                        isResizing
                            ? 'bg-[#435ebe]/15 border-[#435ebe]'
                            : 'bg-gray-50/80 dark:bg-gray-900 border-gray-200 dark:border-gray-800 hover:bg-[#435ebe]/10 hover:border-[#435ebe]/50'
                    }`}
                >
                    <span
                        className={`w-12 h-1 rounded-full transition-all ${
                            isResizing
                                ? 'bg-[#435ebe] w-16'
                                : 'bg-gray-300 dark:bg-gray-700 group-hover:bg-[#435ebe] group-hover:w-16'
                        }`}
                    />
                    {isResizing && (
                        <span className="absolute right-3 px-1.5 py-0.5 rounded bg-[#435ebe] text-white text-[10px] font-mono font-semibold shadow-sm pointer-events-none">
                            {tableHeight}px
                        </span>
                    )}
                </div>
            )}

            {/* Pagination Footer */}
            {showPagination && !isLoading && (
                <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <p className="text-gray-500 dark:text-gray-400">
                        {totalItems === 0
                            ? tr('Menampilkan 0 data', 'Showing 0 entries')
                            : tr(
                                  `Menampilkan ${rangeStart.toLocaleString(fmtLocale)}–${rangeEnd.toLocaleString(fmtLocale)} dari ${totalItems.toLocaleString(fmtLocale)} data`,
                                  `Showing ${rangeStart.toLocaleString(fmtLocale)}–${rangeEnd.toLocaleString(fmtLocale)} of ${totalItems.toLocaleString(fmtLocale)} entries`
                              )}
                        {deferredSearch.trim() && rows.length !== totalItems && (
                            <span className="ml-1 text-gray-400">
                                ({tr(`difilter dari ${rows.length.toLocaleString(fmtLocale)} total`, `filtered from ${rows.length.toLocaleString(fmtLocale)} total`)})
                            </span>
                        )}
                    </p>

                    {totalPages > 1 && (
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setCurrentPage(1)}
                                disabled={safePage <= 1}
                                title={tr('Halaman Pertama', 'First Page')}
                                className="px-2 py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:pointer-events-none"
                            >
                                «
                            </button>
                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={safePage <= 1}
                                title={tr('Sebelumnya', 'Previous')}
                                className="px-2.5 py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:pointer-events-none"
                            >
                                ‹
                            </button>

                            {pageButtons.map((btn, i) =>
                                btn === 'ellipsis' ? (
                                    <span key={`el-${i}`} className="px-1.5 text-gray-400">
                                        …
                                    </span>
                                ) : (
                                    <button
                                        key={btn}
                                        type="button"
                                        onClick={() => setCurrentPage(btn)}
                                        className={`min-w-[28px] px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                                            btn === safePage
                                                ? 'bg-[#435ebe] text-white border border-[#435ebe] shadow-xs'
                                                : 'border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                                        }`}
                                    >
                                        {btn}
                                    </button>
                                )
                            )}

                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={safePage >= totalPages}
                                title={tr('Berikutnya', 'Next')}
                                className="px-2.5 py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:pointer-events-none"
                            >
                                ›
                            </button>
                            <button
                                type="button"
                                onClick={() => setCurrentPage(totalPages)}
                                disabled={safePage >= totalPages}
                                title={tr('Halaman Terakhir', 'Last Page')}
                                className="px-2 py-1 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:pointer-events-none"
                            >
                                »
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default DataTable;
