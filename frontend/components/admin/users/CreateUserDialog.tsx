"use client";

import React, { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import PersonAddAlt1OutlinedIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type { AccountStatusValue, CreateUserPayload } from "@/lib/userManagementApi";

interface CreateUserDialogProps {
  open: boolean;
  availableRoles: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateUserPayload) => Promise<void>;
  formatError: (err: unknown) => string;
}

interface FormValues {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  birth_date: string;
  employee_number: string;
  position: string;
  office: string;
  division: string;
  system_role: string;
  account_status: AccountStatusValue;
}

const INITIAL_VALUES: FormValues = {
  username: "",
  email: "",
  password: "",
  confirmPassword: "",
  first_name: "",
  middle_name: "",
  last_name: "",
  birth_date: "",
  employee_number: "",
  position: "",
  office: "",
  division: "",
  system_role: "Staff",
  account_status: "active",
};

export default function CreateUserDialog(props: CreateUserDialogProps) {
  if (!props.open) return null;
  return <CreateUserDialogInner {...props} />;
}

function CreateUserDialogInner({
  open,
  availableRoles,
  isSubmitting,
  onClose,
  onSubmit,
  formatError,
}: CreateUserDialogProps) {
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("sm"));

  const [values, setValues] = useState<FormValues>(() => ({
    ...INITIAL_VALUES,
    system_role: availableRoles.includes("Staff") ? "Staff" : availableRoles[0] || "Staff",
  }));
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormValues, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const setField = <K extends keyof FormValues>(key: K, val: FormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const validate = (): boolean => {
    const errors: Partial<Record<keyof FormValues, string>> = {};
    if (!values.username.trim()) errors.username = "Username is required.";
    if (!values.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (values.password.length < 8) {
      errors.password = "Password must be at least 8 characters.";
    }
    if (values.password !== values.confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    if (!values.first_name.trim()) errors.first_name = "First name is required.";
    if (!values.last_name.trim()) errors.last_name = "Last name is required.";
    if (!values.birth_date) errors.birth_date = "Birth date is required.";
    if (!values.employee_number.trim()) errors.employee_number = "Employee number is required.";
    if (!values.position.trim()) errors.position = "Position is required.";
    if (!values.office.trim()) errors.office = "Office is required.";
    if (!values.division.trim()) errors.division = "Division is required.";
    if (!values.system_role.trim()) errors.system_role = "System role is required.";

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError(null);
    if (!validate()) return;

    const payload: CreateUserPayload = {
      username: values.username.trim(),
      email: values.email.trim(),
      password: values.password,
      first_name: values.first_name.trim(),
      middle_name: values.middle_name.trim(),
      last_name: values.last_name.trim(),
      birth_date: `${values.birth_date}T00:00:00`,
      employee_number: values.employee_number.trim(),
      position: values.position.trim(),
      office: values.office.trim(),
      division: values.division.trim(),
      system_role: values.system_role,
      account_status: values.account_status,
    };

    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setSubmitError(formatError(err));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={isSubmitting ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      fullScreen={isSmallScreen}
      aria-labelledby="create-user-dialog-title"
      slotProps={{
        paper: {
          sx: {
            borderRadius: isSmallScreen ? 0 : 2.5,
            maxHeight: isSmallScreen ? "100dvh" : "92vh",
            display: "flex",
            flexDirection: "column",
          },
        },
      }}
    >
      <DialogTitle
        id="create-user-dialog-title"
        sx={{
          py: 1.75,
          px: { xs: 2, sm: 3 },
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: "background.default",
        }}
      >
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 800, fontSize: "1.05rem", lineHeight: 1.25 }}>
            Create Personnel Account
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Register a new user account and assign organizational metadata.
          </Typography>
        </Box>
        <IconButton
          size="small"
          aria-label="Close create user dialog"
          disabled={isSubmitting}
          onClick={onClose}
          sx={{ color: "text.secondary" }}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Box
        component="form"
        noValidate
        onSubmit={(e) => void handleFormSubmit(e)}
        sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0, overflow: "hidden" }}
      >
        <DialogContent sx={{ p: { xs: 2, sm: 3 }, flex: 1, overflowY: "auto" }}>
          <Stack spacing={2.25}>
            {submitError && (
              <Alert severity="error" role="alert" sx={{ fontSize: "0.8rem" }}>
                {submitError}
              </Alert>
            )}

            {/* Section 1: Credentials */}
            <Box>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1.25 }}
              >
                Account Credentials
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                  gap: 1.5,
                }}
              >
                <TextField
                  required
                  label="Username"
                  value={values.username}
                  onChange={(e) => setField("username", e.target.value)}
                  error={Boolean(fieldErrors.username)}
                  helperText={fieldErrors.username}
                  autoComplete="off"
                />
                <TextField
                  required
                  type="email"
                  label="Email Address"
                  value={values.email}
                  onChange={(e) => setField("email", e.target.value)}
                  error={Boolean(fieldErrors.email)}
                  helperText={fieldErrors.email}
                  autoComplete="off"
                />
                <TextField
                  required
                  type={showPassword ? "text" : "password"}
                  label="Temporary Password"
                  value={values.password}
                  onChange={(e) => setField("password", e.target.value)}
                  error={Boolean(fieldErrors.password)}
                  helperText={fieldErrors.password || "Minimum 8 characters"}
                  autoComplete="new-password"
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            onClick={() => setShowPassword((prev) => !prev)}
                          >
                            {showPassword ? (
                              <VisibilityOffOutlinedIcon sx={{ fontSize: 17 }} />
                            ) : (
                              <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <TextField
                  required
                  type={showPassword ? "text" : "password"}
                  label="Confirm Password"
                  value={values.confirmPassword}
                  onChange={(e) => setField("confirmPassword", e.target.value)}
                  error={Boolean(fieldErrors.confirmPassword)}
                  helperText={fieldErrors.confirmPassword}
                  autoComplete="new-password"
                />
              </Box>
            </Box>

            <Divider />

            {/* Section 2: Personal Details */}
            <Box>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1.25 }}
              >
                Personal Details
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                  gap: 1.5,
                }}
              >
                <TextField
                  required
                  label="First Name"
                  value={values.first_name}
                  onChange={(e) => setField("first_name", e.target.value)}
                  error={Boolean(fieldErrors.first_name)}
                  helperText={fieldErrors.first_name}
                />
                <TextField
                  label="Middle Name"
                  value={values.middle_name}
                  onChange={(e) => setField("middle_name", e.target.value)}
                />
                <TextField
                  required
                  label="Last Name"
                  value={values.last_name}
                  onChange={(e) => setField("last_name", e.target.value)}
                  error={Boolean(fieldErrors.last_name)}
                  helperText={fieldErrors.last_name}
                />
                <TextField
                  required
                  type="date"
                  label="Birth Date"
                  value={values.birth_date}
                  onChange={(e) => setField("birth_date", e.target.value)}
                  error={Boolean(fieldErrors.birth_date)}
                  helperText={fieldErrors.birth_date}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Box>
            </Box>

            <Divider />

            {/* Section 3: Organization & Role */}
            <Box>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1.25 }}
              >
                Organization & Role
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                  gap: 1.5,
                }}
              >
                <TextField
                  required
                  label="Employee Number"
                  placeholder="e.g. EMP-2025-001"
                  value={values.employee_number}
                  onChange={(e) => setField("employee_number", e.target.value)}
                  error={Boolean(fieldErrors.employee_number)}
                  helperText={fieldErrors.employee_number}
                />
                <TextField
                  required
                  label="Position / Title"
                  placeholder="e.g. Records Specialist"
                  value={values.position}
                  onChange={(e) => setField("position", e.target.value)}
                  error={Boolean(fieldErrors.position)}
                  helperText={fieldErrors.position}
                />
                <TextField
                  required
                  label="Office"
                  placeholder="e.g. Department of Public Records"
                  value={values.office}
                  onChange={(e) => setField("office", e.target.value)}
                  error={Boolean(fieldErrors.office)}
                  helperText={fieldErrors.office}
                />
                <TextField
                  required
                  label="Division"
                  placeholder="e.g. General Archive Division"
                  value={values.division}
                  onChange={(e) => setField("division", e.target.value)}
                  error={Boolean(fieldErrors.division)}
                  helperText={fieldErrors.division}
                />
                <TextField
                  select
                  required
                  label="System Role"
                  value={values.system_role}
                  onChange={(e) => setField("system_role", e.target.value)}
                  error={Boolean(fieldErrors.system_role)}
                  helperText={fieldErrors.system_role}
                >
                  {availableRoles.map((role) => (
                    <MenuItem key={role} value={role}>
                      {role}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  required
                  label="Account Status"
                  value={values.account_status}
                  onChange={(e) => setField("account_status", e.target.value as AccountStatusValue)}
                >
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="disabled">Disabled</MenuItem>
                </TextField>
              </Box>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{
            px: { xs: 2, sm: 3 },
            py: 1.5,
            borderTop: "1px solid",
            borderColor: "divider",
            bgcolor: "background.default",
          }}
        >
          <Button onClick={onClose} disabled={isSubmitting} color="inherit">
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={isSubmitting}
            startIcon={
              isSubmitting ? (
                <CircularProgress size={15} color="inherit" />
              ) : (
                <PersonAddAlt1OutlinedIcon sx={{ fontSize: 17 }} />
              )
            }
          >
            {isSubmitting ? "Creating…" : "Create User"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
