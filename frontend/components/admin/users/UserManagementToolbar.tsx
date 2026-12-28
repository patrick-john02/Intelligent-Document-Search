"use client";

import React, { useState } from "react";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import FormControl from "@mui/material/FormControl";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import TextField from "@mui/material/TextField";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";

import type { UserStatusFilter } from "./useUserManagement";

interface UserManagementToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedRole: string;
  onRoleChange: (value: string) => void;
  availableRoles: string[];
  selectedStatus: UserStatusFilter;
  onStatusChange: (value: UserStatusFilter) => void;
  selectedOffice: string;
  onOfficeChange: (value: string) => void;
  availableOffices: string[];
  isFilterActive: boolean;
  activeFilterCount: number;
  onResetFilters: () => void;
}

export default function UserManagementToolbar({
  searchQuery,
  onSearchChange,
  selectedRole,
  onRoleChange,
  availableRoles,
  selectedStatus,
  onStatusChange,
  selectedOffice,
  onOfficeChange,
  availableOffices,
  isFilterActive,
  activeFilterCount,
  onResetFilters,
}: UserManagementToolbarProps) {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const filterControls = (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        gap: 1,
        alignItems: "center",
        width: { xs: "100%", md: "auto" },
      }}
    >
      <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 145 }, flex: { xs: "1 1 135px", sm: "0 0 auto" } }}>
        <Select
          value={selectedRole}
          onChange={(e) => onRoleChange(e.target.value)}
          displayEmpty
          inputProps={{ "aria-label": "Filter by system role" }}
          sx={{ borderRadius: 1.5, fontSize: "0.82rem", height: 36, bgcolor: "background.paper" }}
        >
          <MenuItem value="All" sx={{ fontSize: "0.82rem" }}>
            All Roles
          </MenuItem>
          <MenuItem value="__SUPERUSER__" sx={{ fontSize: "0.82rem" }}>
            Super Admin
          </MenuItem>
          {availableRoles.map((role) => (
            <MenuItem key={role} value={role} sx={{ fontSize: "0.82rem" }}>
              {role}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 135 }, flex: { xs: "1 1 125px", sm: "0 0 auto" } }}>
        <Select
          value={selectedStatus}
          onChange={(e) => onStatusChange(e.target.value as UserStatusFilter)}
          displayEmpty
          inputProps={{ "aria-label": "Filter by account status" }}
          sx={{ borderRadius: 1.5, fontSize: "0.82rem", height: 36, bgcolor: "background.paper" }}
        >
          <MenuItem value="All" sx={{ fontSize: "0.82rem" }}>
            All Statuses
          </MenuItem>
          <MenuItem value="active" sx={{ fontSize: "0.82rem" }}>
            Active
          </MenuItem>
          <MenuItem value="disabled" sx={{ fontSize: "0.82rem" }}>
            Disabled
          </MenuItem>
        </Select>
      </FormControl>

      {availableOffices.length > 0 && (
        <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 165 }, flex: { xs: "1 1 150px", sm: "0 0 auto" } }}>
          <Select
            value={selectedOffice}
            onChange={(e) => onOfficeChange(e.target.value)}
            displayEmpty
            inputProps={{ "aria-label": "Filter by office" }}
            sx={{ borderRadius: 1.5, fontSize: "0.82rem", height: 36, bgcolor: "background.paper" }}
          >
            <MenuItem value="All" sx={{ fontSize: "0.82rem" }}>
              All Offices
            </MenuItem>
            {availableOffices.map((office) => (
              <MenuItem key={office} value={office} sx={{ fontSize: "0.82rem" }}>
                {office}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}

      {isFilterActive && (
        <Button
          size="small"
          onClick={onResetFilters}
          startIcon={<CloseRoundedIcon sx={{ fontSize: 15 }} />}
          sx={{ fontSize: "0.76rem", color: "text.secondary", height: 36, px: 1 }}
        >
          Clear Filters
        </Button>
      )}
    </Box>
  );

  return (
    <Box
      role="toolbar"
      aria-label="Search and filter personnel accounts"
      sx={{
        py: 1,
        borderBottom: "1px solid",
        borderColor: "divider",
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        flexWrap: { md: "wrap" },
        gap: 1.25,
        alignItems: { xs: "stretch", md: "center" },
        justifyContent: "space-between",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flex: { md: "1 1 280px" }, minWidth: 0 }}>
        <TextField
          size="small"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search name, username, email, employee no., or office..."
          slotProps={{
            htmlInput: { "aria-label": "Search users" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon sx={{ fontSize: 18, color: "text.secondary" }} />
                </InputAdornment>
              ),
              endAdornment: searchQuery ? (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label="Clear search query"
                    onClick={() => onSearchChange("")}
                  >
                    <ClearRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
          sx={{
            flex: 1,
            maxWidth: { md: 420 },
            minWidth: 0,
            "& .MuiOutlinedInput-root": {
              borderRadius: 2,
              fontSize: "0.84rem",
              height: 36,
              bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
            },
          }}
        />

        {isCompact && (
          <Badge badgeContent={activeFilterCount} color="primary" overlap="rectangular">
            <Button
              size="small"
              variant={mobileFiltersOpen || activeFilterCount > 0 ? "contained" : "outlined"}
              color={mobileFiltersOpen || activeFilterCount > 0 ? "primary" : "inherit"}
              aria-expanded={mobileFiltersOpen}
              aria-label="Toggle user filters"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              startIcon={<TuneRoundedIcon sx={{ fontSize: 16 }} />}
              sx={{
                height: 36,
                borderRadius: 1.5,
                flexShrink: 0,
                ...(!(mobileFiltersOpen || activeFilterCount > 0) && {
                  borderColor: "divider",
                  color: "text.secondary",
                }),
              }}
            >
              Filters
            </Button>
          </Badge>
        )}
      </Box>

      {isCompact ? (
        <Collapse in={mobileFiltersOpen} timeout="auto" unmountOnExit>
          <Box sx={{ pt: 0.5 }}>{filterControls}</Box>
        </Collapse>
      ) : (
        filterControls
      )}
    </Box>
  );
}
