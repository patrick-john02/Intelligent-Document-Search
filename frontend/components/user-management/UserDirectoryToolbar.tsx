"use client";

import React, { useState } from "react";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Popover from "@mui/material/Popover";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import type {
  RoleFilterValue,
  UserDirectoryCounts,
  UserDirectoryTab,
} from "./useUserManagement";

interface UserDirectoryToolbarProps {
  tab: UserDirectoryTab;
  onTabChange: (next: UserDirectoryTab) => void;
  counts: UserDirectoryCounts;
  query: string;
  onQueryChange: (next: string) => void;
  role: RoleFilterValue;
  onRoleChange: (next: RoleFilterValue) => void;
  office: string;
  onOfficeChange: (next: string) => void;
  officeOptions: string[];
  onClearFilters: () => void;
  hasActiveFilters: boolean;
}

const TABS: { value: UserDirectoryTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "disabled", label: "Disabled" },
];

export default function UserDirectoryToolbar({
  tab,
  onTabChange,
  counts,
  query,
  onQueryChange,
  role,
  onRoleChange,
  office,
  onOfficeChange,
  officeOptions,
  onClearFilters,
  hasActiveFilters,
}: UserDirectoryToolbarProps) {
  const [filterAnchorEl, setFilterAnchorEl] = useState<HTMLButtonElement | null>(null);

  const activeFilterCount = (role !== "all" ? 1 : 0) + (office !== "all" ? 1 : 0);
  const filterPopoverOpen = Boolean(filterAnchorEl);

  const roleOptions = [
    { value: "all", label: "All roles" },
    { value: "superadmin", label: "Super Admin" },
    { value: "admin", label: "Admin Officer" },
    { value: "staff", label: "Staff" },
  ] as const;

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
        borderBottom: "1px solid",
        borderColor: "divider",
        pb: 1.5,
        mb: 2,
        flexShrink: 0,
      }}
    >
      {/* Top Row: Status Tabs */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 1,
          minWidth: 0,
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, val: UserDirectoryTab) => onTabChange(val)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Filter users by account status"
          sx={{
            minHeight: 40,
            maxWidth: "100%",
            "& .MuiTab-root": {
              minHeight: 40,
              py: 0.75,
              px: 1.5,
              fontWeight: 600,
              fontSize: "0.85rem",
              textTransform: "none",
            },
          }}
        >
          {TABS.map((item) => {
            const count = counts[item.value];
            return (
              <Tab
                key={item.value}
                value={item.value}
                label={
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                    <span>{item.label}</span>
                    <Chip
                      size="small"
                      label={count}
                      color={item.value === tab ? "primary" : "default"}
                      sx={{
                        height: 20,
                        fontSize: "0.72rem",
                        fontWeight: 600,
                        px: 0.25,
                      }}
                    />
                  </Stack>
                }
              />
            );
          })}
        </Tabs>

        {hasActiveFilters && (
          <Button
            size="small"
            variant="text"
            onClick={onClearFilters}
            sx={{
              display: { xs: "none", md: "inline-flex" },
              flexShrink: 0,
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.8rem",
            }}
          >
            Clear filters
          </Button>
        )}
      </Box>

      {/* Bottom Row: Search Input + Role / Office Filters */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.25,
          flexWrap: "wrap",
        }}
      >
        <TextField
          size="small"
          placeholder="Search name, username, email, or employee no."
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          slotProps={{
            htmlInput: {
              "aria-label": "Search users by name, username, email, or employee number",
            },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon
                    sx={{ fontSize: 18, color: "text.secondary" }}
                    aria-hidden="true"
                  />
                </InputAdornment>
              ),
              endAdornment: query ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label="Clear search"
                    onClick={() => onQueryChange("")}
                  >
                    <ClearRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
          sx={{
            flex: { xs: "1 1 180px", md: "0 1 380px" },
            minWidth: 0,
            "& .MuiInputBase-root": {
              borderRadius: 2,
              fontSize: "0.85rem",
              bgcolor: (theme) => alpha(theme.palette.background.paper, 0.8),
            },
          }}
        />

        {/* Desktop Inline Filters (>= md) */}
        <Stack
          direction="row"
          spacing={1.25}
          sx={{
            display: { xs: "none", md: "flex" },
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <TextField
            select
            size="small"
            label="Role"
            value={role}
            onChange={(e) => onRoleChange(e.target.value as RoleFilterValue)}
            sx={{ minWidth: 160 }}
          >
            {roleOptions.map((opt) => (
              <MenuItem key={opt.value} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Office"
            value={office}
            onChange={(e) => onOfficeChange(e.target.value)}
            sx={{ minWidth: 210, maxWidth: 260 }}
          >
            <MenuItem value="all">All offices</MenuItem>
            {officeOptions.map((opt) => (
              <MenuItem key={opt} value={opt}>
                <Typography variant="body2" noWrap sx={{ maxWidth: 260 }}>
                  {opt}
                </Typography>
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        {/* Mobile Filters Button + Popover (< md) */}
        <Box sx={{ display: { xs: "inline-flex", md: "none" }, flexShrink: 0 }}>
          <Badge
            badgeContent={activeFilterCount}
            color="primary"
            invisible={activeFilterCount === 0}
          >
            <Button
              variant="outlined"
              size="small"
              color="inherit"
              aria-haspopup="true"
              aria-expanded={filterPopoverOpen}
              startIcon={<FilterListRoundedIcon fontSize="small" />}
              onClick={(e) => setFilterAnchorEl(e.currentTarget)}
              sx={{
                borderColor: "divider",
                color: "text.primary",
                bgcolor: "background.paper",
                textTransform: "none",
                fontWeight: 600,
              }}
            >
              Filters
            </Button>
          </Badge>

          <Popover
            open={filterPopoverOpen}
            anchorEl={filterAnchorEl}
            onClose={() => setFilterAnchorEl(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
            slotProps={{
              paper: {
                sx: {
                  mt: 1,
                  p: 2,
                  width: 280,
                  maxWidth: "calc(100vw - 32px)",
                  borderRadius: 2,
                },
              },
            }}
          >
            <Stack spacing={2}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Filter users
              </Typography>

              <TextField
                select
                fullWidth
                size="small"
                label="Role"
                value={role}
                onChange={(e) => onRoleChange(e.target.value as RoleFilterValue)}
              >
                {roleOptions.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                fullWidth
                size="small"
                label="Office"
                value={office}
                onChange={(e) => onOfficeChange(e.target.value)}
              >
                <MenuItem value="all">All offices</MenuItem>
                {officeOptions.map((opt) => (
                  <MenuItem key={opt} value={opt}>
                    <Typography variant="body2" noWrap sx={{ maxWidth: 230 }}>
                      {opt}
                    </Typography>
                  </MenuItem>
                ))}
              </TextField>

              <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                {activeFilterCount > 0 && (
                  <Button
                    size="small"
                    onClick={() => {
                      onRoleChange("all");
                      onOfficeChange("all");
                    }}
                  >
                    Reset
                  </Button>
                )}
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => setFilterAnchorEl(null)}
                >
                  Done
                </Button>
              </Stack>
            </Stack>
          </Popover>
        </Box>
      </Box>
    </Box>
  );
}
