import { useMemo, type RefObject } from "react";
import { AgGridReact } from "ag-grid-react";
import {
  AllCommunityModule,
  colorSchemeDark,
  colorSchemeLight,
  colorSchemeLightWarm,
  themeQuartz,
  type ColDef,
} from "ag-grid-community";
import type {
  CsvGridRow,
  CsvTable,
  ResolvedTheme,
} from "../../types/workspace";

export interface CsvEditorProps {
  table: CsvTable;
  resolvedTheme: ResolvedTheme;
  fontFamily: string;
  fontSize: number;
  searchHighlightCell?: { rowId: string; key: string };
  gridRef: RefObject<AgGridReact<CsvGridRow>>;
  onRowsChange: (rows: CsvGridRow[]) => void;
}

function buildGridTheme(resolvedTheme: ResolvedTheme, fontFamily: string, fontSize: number) {
  const fontStack = `${fontFamily}, "JetBrains Mono", Consolas, monospace`;

  if (resolvedTheme === "dark") {
    return themeQuartz.withPart(colorSchemeDark).withParams({
      fontFamily: fontStack,
      fontSize,
      headerFontSize: Math.max(11, Math.round(fontSize * 0.92)),
      backgroundColor: "#141619",
      foregroundColor: "#eceef2",
      headerBackgroundColor: "#0f1114",
      headerTextColor: "#c5cbd6",
      borderColor: "rgba(255, 255, 255, 0.08)",
      oddRowBackgroundColor: "#171a1e",
      rowHoverColor: "rgba(96, 165, 250, 0.09)",
      selectedRowBackgroundColor: "rgba(96, 165, 250, 0.16)",
      accentColor: "#60a5fa",
      browserColorScheme: "dark",
      wrapperBorderRadius: 0,
    });
  }

  if (resolvedTheme === "paper") {
    return themeQuartz.withPart(colorSchemeLightWarm).withParams({
      fontFamily: fontStack,
      fontSize,
      headerFontSize: Math.max(11, Math.round(fontSize * 0.92)),
      backgroundColor: "#faf8f4",
      foregroundColor: "#25211c",
      headerBackgroundColor: "#f2eee6",
      headerTextColor: "#4a4238",
      borderColor: "#e6dfd4",
      oddRowBackgroundColor: "#f6f2ea",
      rowHoverColor: "rgba(42, 91, 140, 0.06)",
      selectedRowBackgroundColor: "rgba(42, 91, 140, 0.11)",
      accentColor: "#2a5b8c",
      browserColorScheme: "light",
      wrapperBorderRadius: 0,
    });
  }

  return themeQuartz.withPart(colorSchemeLight).withParams({
    fontFamily: fontStack,
    fontSize,
    headerFontSize: Math.max(11, Math.round(fontSize * 0.92)),
    backgroundColor: "#ffffff",
    foregroundColor: "#18181b",
    headerBackgroundColor: "#f7f8fa",
    headerTextColor: "#3f3f46",
    borderColor: "#eaedf2",
    oddRowBackgroundColor: "#fafbfc",
    rowHoverColor: "rgba(37, 99, 235, 0.05)",
    selectedRowBackgroundColor: "rgba(37, 99, 235, 0.09)",
    accentColor: "#2563eb",
    browserColorScheme: "light",
    wrapperBorderRadius: 0,
  });
}

export function CsvEditor({
  table,
  resolvedTheme,
  fontFamily,
  fontSize,
  searchHighlightCell,
  gridRef,
  onRowsChange,
}: CsvEditorProps) {
  const theme = useMemo(
    () => buildGridTheme(resolvedTheme, fontFamily, fontSize),
    [resolvedTheme, fontFamily, fontSize],
  );

  const columns = useMemo<ColDef<CsvGridRow>[]>(
    () =>
      table.keys.map((key, index) => {
        const headerLen = table.headers[index]?.length ?? 4;
        const maxSampleLen = table.rows
          .slice(0, 40)
          .reduce((max, row) => Math.max(max, (row[key] ?? "").length), headerLen);
        const weight = Number(
          Math.max(0.75, Math.min(2.6, maxSampleLen / 8)).toFixed(2),
        );
        return {
          field: key,
          headerName: table.headers[index],
          editable: true,
          sortable: true,
          filter: true,
          resizable: true,
          minWidth: 96,
          flex: weight,
          cellClassRules: {
            "csv-search-hit": (params) =>
              searchHighlightCell?.rowId === params.data?.__rowId &&
              searchHighlightCell?.key === key,
          },
        };
      }),
    [searchHighlightCell, table],
  );

  return (
    <div className="csv-stage">
      <AgGridReact<CsvGridRow>
        ref={gridRef}
        theme={theme}
        modules={[AllCommunityModule]}
        rowData={table.rows}
        columnDefs={columns}
        getRowId={(params) => params.data.__rowId}
        rowSelection={{ mode: "multiRow" }}
        defaultColDef={{ editable: true, sortable: true, resizable: true }}
        onCellValueChanged={(event) => {
          const rows: CsvGridRow[] = [];
          event.api.forEachNode((node) => {
            if (node.data) rows.push(node.data);
          });
          onRowsChange(rows);
        }}
      />
    </div>
  );
}
