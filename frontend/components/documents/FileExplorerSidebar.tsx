"use client";

import React, { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";

import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import FolderOpenRoundedIcon from "@mui/icons-material/FolderOpenRounded";
import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import MenuOpenRoundedIcon from "@mui/icons-material/MenuOpenRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";

import { ArchiveDocument, DocumentFileType } from "./types";

interface FileExplorerSidebarProps {
  documents: ArchiveDocument[];
  categories?: string[];
  selectedCategory: string;
  selectedCabinet: string;
  selectedFileType: string;
  onSelectCategory: (category: string) => void;
  onSelectCabinet: (cabinet: string) => void;
  onSelectFileType: (fileType: string) => void;
  onSelectAll: () => void;
  isOpen: boolean;
  onToggleOpen: () => void;
}

const FORMAT_ITEMS: {
  type: DocumentFileType;
  label: string;
  paletteKey: "error" | "success" | "info" | "secondary" | "primary";
  icon: React.ReactElement;
}[] = [
  {
    type: "pdf",
    label: "PDF (.pdf)",
    paletteKey: "error",
    icon: <PictureAsPdfRoundedIcon sx={{ fontSize: 16, color: "error.main" }} />,
  },
  {
    type: "xlsx",
    label: "Spreadsheet",
    paletteKey: "success",
    icon: <TableChartRoundedIcon sx={{ fontSize: 16, color: "success.main" }} />,
  },
  {
    type: "docx",
    label: "Word (.docx)",
    paletteKey: "info",
    icon: <ArticleRoundedIcon sx={{ fontSize: 16, color: "info.main" }} />,
  },
  {
    type: "image",
    label: "Images",
    paletteKey: "secondary",
    icon: <ImageOutlinedIcon sx={{ fontSize: 16, color: "secondary.main" }} />,
  },
  {
    type: "other",
    label: "Other Files",
    paletteKey: "primary",
    icon: <InsertDriveFileOutlinedIcon sx={{ fontSize: 16, color: "text.secondary" }} />,
  },
];

export default function FileExplorerSidebar({
  documents,
  categories = [],
  selectedCategory,
  selectedCabinet,
  selectedFileType,
  onSelectCategory,
  onSelectCabinet,
  onSelectFileType,
  onSelectAll,
  isOpen,
  onToggleOpen,
}: FileExplorerSidebarProps) {
  const theme = useTheme();
  const isCompactViewport = useMediaQuery(theme.breakpoints.down("md"));

  const [categoriesOpen, setCategoriesOpen] = useState(true);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [cabinetsOpen, setCabinetsOpen] = useState(true);

  const categoryTree = useMemo(() => {
    const map = new Map<string, { total: number; types: Record<DocumentFileType, number> }>();

    // Seed real backend categories so empty categories remain discoverable
    categories.forEach((catName) => {
      if (catName && !map.has(catName)) {
        map.set(catName, { total: 0, types: { pdf: 0, xlsx: 0, docx: 0, image: 0, other: 0 } });
      }
    });

    documents.forEach((doc) => {
      const cat = doc.category || "Uncategorized";
      const entry = map.get(cat) ?? {
        total: 0,
        types: { pdf: 0, xlsx: 0, docx: 0, image: 0, other: 0 },
      };
      entry.total += 1;
      if (doc.fileType && entry.types[doc.fileType] !== undefined) {
        entry.types[doc.fileType] += 1;
      }
      map.set(cat, entry);
    });

    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [documents, categories]);

  const { cabinetEntries, unassignedCount } = useMemo(() => {
    const counts = new Map<string, number>();
    let unassigned = 0;
    documents.forEach((doc) => {
      const cab = doc.cabinet.trim();
      if (cab) counts.set(cab, (counts.get(cab) ?? 0) + 1);
      else unassigned += 1;
    });
    return {
      cabinetEntries: Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b)),
      unassignedCount: unassigned,
    };
  }, [documents]);

  const isAllSelected =
    selectedCategory === "All" &&
    selectedCabinet === "All" &&
    selectedFileType === "All";

  const closeIfMobile = () => {
    if (isCompactViewport && isOpen) onToggleOpen();
  };

  const toggleCategoryExpand = (cat: string) => {
    setExpandedCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  if (!isOpen) return null;

  const content = (
    <Box
      component="aside"
      aria-label="Archive directory navigation"
      sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          px: 2,
          py: 1.25,
          borderBottom: "1px solid",
          borderColor: "divider",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <FolderOpenRoundedIcon sx={{ fontSize: 19, color: "primary.main" }} />
          <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.86rem" }}>
            Archive Directory
          </Typography>
        </Box>

        <Tooltip title="Close archive directory">
          <IconButton
            size="small"
            onClick={onToggleOpen}
            aria-label="Close archive directory"
            sx={{ color: "text.secondary" }}
          >
            {isCompactViewport ? <CloseRoundedIcon fontSize="small" /> : <MenuOpenRoundedIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flex: 1, overflowY: "auto", p: 1 }}>
        <List component="nav" aria-label="Archive categories and cabinets" dense disablePadding>
          <ListItemButton
            selected={isAllSelected}
            onClick={() => {
              onSelectAll();
              closeIfMobile();
            }}
            sx={{ borderRadius: 1, py: 0.7, mb: 0.5 }}
          >
            <ListItemIcon sx={{ minWidth: 30, color: isAllSelected ? "primary.main" : "text.secondary" }}>
              <HomeRoundedIcon sx={{ fontSize: 19 }} />
            </ListItemIcon>
            <ListItemText
              primary={
                <Typography sx={{ fontSize: "0.82rem", fontWeight: isAllSelected ? 700 : 500 }}>
                  All Documents
                </Typography>
              }
            />
            <Chip
              label={documents.length}
              size="small"
              color={isAllSelected ? "primary" : "default"}
              sx={{ height: 18, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
            />
          </ListItemButton>

          <Divider sx={{ my: 1 }} />

          <ListItemButton
            onClick={() => setCategoriesOpen((prev) => !prev)}
            aria-expanded={categoriesOpen}
            sx={{ borderRadius: 1, py: 0.5, color: "text.secondary" }}
          >
            <ListItemIcon sx={{ minWidth: 24, color: "inherit" }}>
              {categoriesOpen ? <ExpandMoreRoundedIcon sx={{ fontSize: 18 }} /> : <ChevronRightRoundedIcon sx={{ fontSize: 18 }} />}
            </ListItemIcon>
            <ListItemText
              primary={
                <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.06em" }}>
                  CATEGORIES
                </Typography>
              }
            />
          </ListItemButton>

          <Collapse in={categoriesOpen} timeout="auto" unmountOnExit>
            <Box sx={{ pl: 0.5 }}>
              {categoryTree.length === 0 ? (
                <Typography variant="caption" sx={{ color: "text.secondary", display: "block", px: 1.5, py: 1 }}>
                  No categories yet
                </Typography>
              ) : (
                categoryTree.map(([cat, catData]) => {
                  const isCatExpanded = Boolean(expandedCategories[cat]);
                  const isCatSelected = selectedCategory === cat && selectedFileType === "All";
                  const isChildSelected = selectedCategory === cat && selectedFileType !== "All";
                  const hasFormats = catData.total > 0;

                  return (
                    <Box key={cat} sx={{ mb: 0.25 }}>
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        {hasFormats ? (
                          <IconButton
                            size="small"
                            aria-expanded={isCatExpanded}
                            aria-label={`${isCatExpanded ? "Collapse" : "Expand"} ${cat}`}
                            onClick={() => toggleCategoryExpand(cat)}
                            sx={{ p: 0.35, color: "text.secondary", mr: 0.25 }}
                          >
                            {isCatExpanded ? (
                              <ExpandMoreRoundedIcon sx={{ fontSize: 16 }} />
                            ) : (
                              <ChevronRightRoundedIcon sx={{ fontSize: 16 }} />
                            )}
                          </IconButton>
                        ) : (
                          <Box sx={{ width: 26, flexShrink: 0 }} />
                        )}

                        <ListItemButton
                          selected={isCatSelected}
                          onClick={() => {
                            onSelectCategory(isCatSelected ? "All" : cat);
                            onSelectFileType("All");
                            closeIfMobile();
                          }}
                          sx={{ borderRadius: 1, py: 0.5, px: 0.75, flex: 1, minWidth: 0 }}
                        >
                          <ListItemIcon
                            sx={{
                              minWidth: 24,
                              color: isCatSelected || isChildSelected ? "primary.main" : "warning.main",
                            }}
                          >
                            {isCatExpanded || isCatSelected ? (
                              <FolderOpenRoundedIcon sx={{ fontSize: 17 }} />
                            ) : (
                              <FolderRoundedIcon sx={{ fontSize: 17 }} />
                            )}
                          </ListItemIcon>
                          <ListItemText
                            primary={
                              <Typography
                                noWrap
                                sx={{
                                  fontSize: "0.79rem",
                                  fontWeight: isCatSelected ? 700 : isChildSelected ? 600 : 500,
                                  color: isCatSelected ? "primary.main" : "text.primary",
                                }}
                              >
                                {cat}
                              </Typography>
                            }
                          />
                          <Typography
                            variant="caption"
                            sx={{
                              fontSize: "0.68rem",
                              fontWeight: isCatSelected ? 700 : 500,
                              color: isCatSelected ? "primary.main" : "text.secondary",
                              ml: 0.5,
                            }}
                          >
                            {catData.total}
                          </Typography>
                        </ListItemButton>
                      </Box>

                      <Collapse in={isCatExpanded && hasFormats} timeout="auto" unmountOnExit>
                        <Box
                          sx={{
                            pl: 2,
                            ml: 1.5,
                            borderLeft: "1px dashed",
                            borderColor: "divider",
                            display: "flex",
                            flexDirection: "column",
                            gap: 0.25,
                            py: 0.25,
                          }}
                        >
                          {FORMAT_ITEMS.map((fmt) => {
                            const count = catData.types[fmt.type] || 0;
                            if (count === 0) return null;
                            const isSubSelected = selectedCategory === cat && selectedFileType === fmt.type;

                            return (
                              <ListItemButton
                                key={fmt.type}
                                selected={isSubSelected}
                                onClick={() => {
                                  if (isSubSelected) {
                                    onSelectFileType("All");
                                  } else {
                                    onSelectCategory(cat);
                                    onSelectFileType(fmt.type);
                                  }
                                  closeIfMobile();
                                }}
                                sx={{
                                  borderRadius: 1,
                                  py: 0.4,
                                  px: 1,
                                  "&.Mui-selected": {
                                    bgcolor: (t) => alpha(t.palette[fmt.paletteKey].main, 0.1),
                                    color: `${fmt.paletteKey}.main`,
                                  },
                                }}
                              >
                                <ListItemIcon sx={{ minWidth: 22 }}>{fmt.icon}</ListItemIcon>
                                <ListItemText
                                  primary={
                                    <Typography
                                      noWrap
                                      sx={{
                                        fontSize: "0.75rem",
                                        fontWeight: isSubSelected ? 700 : 500,
                                        color: isSubSelected ? `${fmt.paletteKey}.main` : "text.secondary",
                                      }}
                                    >
                                      {fmt.label}
                                    </Typography>
                                  }
                                />
                                <Typography variant="caption" sx={{ fontSize: "0.68rem", color: "text.secondary" }}>
                                  {count}
                                </Typography>
                              </ListItemButton>
                            );
                          })}
                        </Box>
                      </Collapse>
                    </Box>
                  );
                })
              )}
            </Box>
          </Collapse>

          <Divider sx={{ my: 1 }} />

          <ListItemButton
            onClick={() => setCabinetsOpen((prev) => !prev)}
            aria-expanded={cabinetsOpen}
            sx={{ borderRadius: 1, py: 0.5, color: "text.secondary" }}
          >
            <ListItemIcon sx={{ minWidth: 24, color: "inherit" }}>
              {cabinetsOpen ? <ExpandMoreRoundedIcon sx={{ fontSize: 18 }} /> : <ChevronRightRoundedIcon sx={{ fontSize: 18 }} />}
            </ListItemIcon>
            <ListItemText
              primary={
                <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.06em" }}>
                  PHYSICAL CABINETS
                </Typography>
              }
            />
          </ListItemButton>

          <Collapse in={cabinetsOpen} timeout="auto" unmountOnExit>
            <List component="div" dense disablePadding sx={{ pl: 1 }}>
              {cabinetEntries.length === 0 && unassignedCount === 0 ? (
                <Typography variant="caption" sx={{ color: "text.secondary", display: "block", px: 1.5, py: 1 }}>
                  No cabinets assigned
                </Typography>
              ) : (
                <>
                  {cabinetEntries.map(([cab, count]) => {
                    const isSelected = selectedCabinet === cab;
                    return (
                      <ListItemButton
                        key={cab}
                        selected={isSelected}
                        onClick={() => {
                          onSelectCabinet(isSelected ? "All" : cab);
                          onSelectFileType("All");
                          closeIfMobile();
                        }}
                        sx={{ borderRadius: 1, py: 0.5, my: 0.25 }}
                      >
                        <ListItemIcon sx={{ minWidth: 26, color: isSelected ? "primary.main" : "text.secondary" }}>
                          <Inventory2OutlinedIcon sx={{ fontSize: 16 }} />
                        </ListItemIcon>
                        <ListItemText
                          primary={
                            <Typography noWrap sx={{ fontSize: "0.8rem", fontWeight: isSelected ? 700 : 500 }}>
                              {cab}
                            </Typography>
                          }
                        />
                        <Typography
                          variant="caption"
                          sx={{
                            fontSize: "0.7rem",
                            color: isSelected ? "primary.main" : "text.secondary",
                            fontWeight: isSelected ? 700 : 500,
                            ml: 0.5,
                          }}
                        >
                          {count}
                        </Typography>
                      </ListItemButton>
                    );
                  })}
                  {unassignedCount > 0 && (
                    <ListItemButton
                      selected={selectedCabinet === "__UNASSIGNED__"}
                      onClick={() => {
                        onSelectCabinet(selectedCabinet === "__UNASSIGNED__" ? "All" : "__UNASSIGNED__");
                        onSelectFileType("All");
                        closeIfMobile();
                      }}
                      sx={{ borderRadius: 1, py: 0.5, my: 0.25 }}
                    >
                      <ListItemIcon
                        sx={{
                          minWidth: 26,
                          color: selectedCabinet === "__UNASSIGNED__" ? "primary.main" : "text.secondary",
                        }}
                      >
                        <Inventory2OutlinedIcon sx={{ fontSize: 16 }} />
                      </ListItemIcon>
                      <ListItemText
                        primary={
                          <Typography
                            noWrap
                            sx={{
                              fontSize: "0.8rem",
                              fontWeight: selectedCabinet === "__UNASSIGNED__" ? 700 : 500,
                              color: "text.secondary",
                            }}
                          >
                            Unassigned
                          </Typography>
                        }
                      />
                      <Typography variant="caption" sx={{ fontSize: "0.7rem", color: "text.secondary", ml: 0.5 }}>
                        {unassignedCount}
                      </Typography>
                    </ListItemButton>
                  )}
                </>
              )}
            </List>
          </Collapse>
        </List>
      </Box>
    </Box>
  );

  if (isCompactViewport) {
    return (
      <Drawer
        anchor="left"
        open={isOpen}
        onClose={onToggleOpen}
        slotProps={{
          paper: {
            sx: {
              width: { xs: "82vw", sm: 290 },
              maxWidth: 320,
              bgcolor: "background.paper",
            },
          },
        }}
      >
        {content}
      </Drawer>
    );
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        width: 260,
        flexShrink: 0,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "background.paper",
        borderColor: "divider",
        borderRadius: 1.5,
        overflow: "hidden",
      }}
    >
      {content}
    </Paper>
  );
}
