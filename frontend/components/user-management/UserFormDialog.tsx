"use client";

import React, { useMemo, useState } from "react";
import dayjs, { Dayjs } from "dayjs";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type { User } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import type {
  AccountStatus,
  AssignableRole,
  CreateUserPayload,
  ManagedUser,
  UpdateUserPayload,
} from "@/lib/userManagementApi";
import { generateSecurePassword } from "./mockUsers";
import { formatApiError } from "./useUserManagement";
import { getUserActionPermissions, isSelf } from "./userFormatters";

interface UserFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  user?: ManagedUser | null;
  currentUser: User | null;
  submitting: boolean;
  onClose: () => void;
  onSubmitCreate: (payload: CreateUserPayload) => Promise<void>;
  onSubmitEdit: (id: number, payload: UpdateUserPayload) => Promise<void>;
}

interface FormValues {
  first_name: string;
  middle_name: string;
  last_name: string;
  birth_date: string; // YYYY-MM-DD or ""
  employee_number: string;
  position: string;
  office: string;
  division: string;
  username: string;
  email: string;
  system_role: AssignableRole;
  password: string;
  account_status: AccountStatus;
}

type FieldErrors = Partial<Record<keyof FormValues, string>>;

const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getInitialValues(mode: "create" | "edit", user?: ManagedUser | null): FormValues {
  if (mode === "edit" && user) {
    const assignableRole: AssignableRole = user.system_role_id === 1 ? "Admin" : "Staff";
    return {
      first_name: user.first_name ?? "",
      middle_name: user.middle_name ?? "",
      last_name: user.last_name ?? "",
      birth_date: user.birth_date ?? "",
      employee_number: user.employee_number ?? "",
      position: user.position ?? "",
      office: user.office ?? "",
      division: user.division ?? "",
      username: user.username ?? "",
      email: user.email ?? "",
      system_role: assignableRole,
      password: "",
      account_status: user.account_status ?? "active",
    };
  }

  return {
    first_name: "",
    middle_name: "",
    last_name: "",
    birth_date: "",
    employee_number: "",
    position: "",
    office: "",
    division: "",
    username: "",
    email: "",
    system_role: "Staff",
    password: "",
    account_status: "active",
  };
}

function validateField(
  field: keyof FormValues,
  values: FormValues,
  mode: "create" | "edit"
): string | undefined {
  const val = values[field].trim();

  switch (field) {
    case "first_name":
      return val ? undefined : "First name is required.";
    case "last_name":
      return val ? undefined : "Last name is required.";
    case "birth_date": {
      if (!val) return "Birth date is required.";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return "Enter a valid birth date.";
      const parsed = dayjs(val);
      if (!parsed.isValid()) return "Enter a valid birth date.";
      const today = dayjs().startOf("day");
      if (!parsed.isBefore(today, "day")) return "Birth date must be in the past.";
      if (today.diff(parsed, "year") < 18) return "User must be at least 18 years old.";
      return undefined;
    }
    case "employee_number":
      return val ? undefined : "Employee number is required.";
    case "position":
      return val ? undefined : "Position is required.";
    case "office":
      return val ? undefined : "Office is required.";
    case "division":
      return val ? undefined : "Division is required.";
    case "username":
      if (mode === "edit") return undefined;
      if (!val) return "Username is required.";
      if (!USERNAME_PATTERN.test(val)) {
        return "Use 3–32 lowercase letters, numbers, dots, underscores, or hyphens.";
      }
      return undefined;
    case "email":
      if (!val) return "Email address is required.";
      if (!EMAIL_PATTERN.test(val)) return "Enter a valid email address.";
      return undefined;
    case "password":
      if (mode === "edit") return undefined;
      if (!val) return "Initial password is required.";
      if (val.length < 12) return "Password must be at least 12 characters.";
      return undefined;
    default:
      return undefined;
  }
}

function validateAll(values: FormValues, mode: "create" | "edit"): FieldErrors {
  const fields: (keyof FormValues)[] = [
    "first_name",
    "last_name",
    "birth_date",
    "employee_number",
    "position",
    "office",
    "division",
    "username",
    "email",
    "password",
  ];
  const errors: FieldErrors = {};
  for (const field of fields) {
    const err = validateField(field, values, mode);
    if (err) errors[field] = err;
  }
  return errors;
}

export default function UserFormDialog({
  open,
  mode,
  user,
  currentUser,
  submitting,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: UserFormDialogProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const initialValues = useMemo(() => getInitialValues(mode, user), [mode, user]);
  const [values, setValues] = useState<FormValues>(initialValues);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [discardPromptOpen, setDiscardPromptOpen] = useState(false);

  const editingSelf = Boolean(mode === "edit" && user && isSelf(user, currentUser));
  const permissions =
    mode === "edit" && user ? getUserActionPermissions(currentUser, user) : null;
  const roleDisabled = Boolean(
    mode === "edit" && (editingSelf || (permissions && !permissions.changeRole.allowed))
  );
  const statusDisabled = Boolean(
    mode === "edit" &&
      user &&
      permissions &&
      ((user.account_status === "active" && !permissions.disable.allowed) ||
        (user.account_status === "disabled" && !permissions.enable.allowed))
  );

  const isDirty = useMemo(() => {
    return (Object.keys(initialValues) as (keyof FormValues)[]).some(
      (key) => values[key] !== initialValues[key]
    );
  }, [initialValues, values]);

  const handleFieldChange = (field: keyof FormValues, value: string) => {
    setValues((prev) => {
      const next = { ...prev, [field]: value };
      if (errors[field]) {
        setErrors((prevErrors) => ({
          ...prevErrors,
          [field]: validateField(field, next, mode),
        }));
      }
      return next;
    });
    if (formError) setFormError(null);
  };

  const handleBlur = (field: keyof FormValues) => {
    const error = validateField(field, values, mode);
    setErrors((prev) => ({ ...prev, [field]: error }));
  };

  const handleBirthDateChange = (nextDate: Dayjs | null) => {
    const formatted = nextDate && nextDate.isValid() ? nextDate.format("YYYY-MM-DD") : "";
    handleFieldChange("birth_date", formatted);
  };

  const handleGeneratePassword = () => {
    const generated = generateSecurePassword(16);
    setValues((prev) => ({ ...prev, password: generated }));
    setShowPassword(true);
    setErrors((prev) => ({ ...prev, password: undefined }));
  };

  const requestClose = () => {
    if (submitting) return;
    if (isDirty) {
      setDiscardPromptOpen(true);
      return;
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    const validationErrors = validateAll(values, mode);
    setErrors(validationErrors);
    setFormError(null);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    try {
      if (mode === "create") {
        const payload: CreateUserPayload = {
          first_name: values.first_name.trim(),
          middle_name: values.middle_name.trim(),
          last_name: values.last_name.trim(),
          birth_date: values.birth_date.trim(),
          employee_number: values.employee_number.trim(),
          position: values.position.trim(),
          office: values.office.trim(),
          division: values.division.trim(),
          username: values.username.trim(),
          email: values.email.trim(),
          system_role: values.system_role,
          password: values.password.trim(),
        };
        await onSubmitCreate(payload);
      } else if (user) {
        const payload: UpdateUserPayload = {
          first_name: values.first_name.trim(),
          middle_name: values.middle_name.trim(),
          last_name: values.last_name.trim(),
          birth_date: values.birth_date.trim(),
          employee_number: values.employee_number.trim(),
          position: values.position.trim(),
          office: values.office.trim(),
          division: values.division.trim(),
          email: values.email.trim(),
          ...(roleDisabled ? {} : { system_role: values.system_role }),
          ...(statusDisabled ? {} : { account_status: values.account_status }),
        };
        await onSubmitEdit(user.id, payload);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const msg = err.message || "Invalid input.";
        if (/username or email/i.test(msg)) {
          setErrors((prev) => ({
            ...prev,
            ...(mode === "create" ? { username: msg } : {}),
            email: msg,
          }));
          return;
        }
        if (/email/i.test(msg)) {
          setErrors((prev) => ({ ...prev, email: msg }));
          return;
        }
        if (/username/i.test(msg) && mode === "create") {
          setErrors((prev) => ({ ...prev, username: msg }));
          return;
        }
      }
      setFormError(formatApiError(err, "Could not save user account. Please try again."));
    }
  };

  const birthDateValue = values.birth_date ? dayjs(values.birth_date) : null;
  const passwordHelperText = errors.password
    ? errors.password
    : values.password.trim().length >= 12
    ? `Min. 12 characters. Current length: ${values.password.trim().length} characters.`
    : "Min. 12 characters.";

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        fullWidth
        maxWidth="md"
        fullScreen={isMobile}
        aria-labelledby="user-form-dialog-title"
      >
        <Box component="form" onSubmit={handleSubmit} noValidate sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
          <DialogTitle
            id="user-form-dialog-title"
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              pr: 1.5,
            }}
          >
            <Box>
              <Typography variant="h6" component="span" sx={{ fontWeight: 700, fontSize: "1.05rem" }}>
                {mode === "create" ? "Add User" : "Edit User"}
              </Typography>
              <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
                {mode === "create"
                  ? "Provision a new personnel account for archive access."
                  : `Update account details for @${user?.username ?? ""}.`}
              </Typography>
            </Box>
            <IconButton
              size="small"
              aria-label="Close dialog"
              onClick={requestClose}
              disabled={submitting}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          </DialogTitle>

          <DialogContent dividers>
            <Stack spacing={3}>
              {formError && (
                <Alert severity="error" sx={{ borderRadius: 2 }}>
                  {formError}
                </Alert>
              )}

              {/* Identity Section */}
              <Box>
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 1.25 }}
                >
                  Identity
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      label="First name"
                      value={values.first_name}
                      onChange={(e) => handleFieldChange("first_name", e.target.value)}
                      onBlur={() => handleBlur("first_name")}
                      error={Boolean(errors.first_name)}
                      helperText={errors.first_name}
                      disabled={submitting}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      label="Middle name (optional)"
                      value={values.middle_name}
                      onChange={(e) => handleFieldChange("middle_name", e.target.value)}
                      disabled={submitting}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      label="Last name"
                      value={values.last_name}
                      onChange={(e) => handleFieldChange("last_name", e.target.value)}
                      onBlur={() => handleBlur("last_name")}
                      error={Boolean(errors.last_name)}
                      helperText={errors.last_name}
                      disabled={submitting}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <LocalizationProvider dateAdapter={AdapterDayjs}>
                      <DatePicker
                        label="Birth date"
                        value={birthDateValue}
                        onChange={handleBirthDateChange}
                        disableFuture
                        format="YYYY-MM-DD"
                        disabled={submitting}
                        slotProps={{
                          textField: {
                            fullWidth: true,
                            size: "small",
                            required: true,
                            error: Boolean(errors.birth_date),
                            helperText: errors.birth_date,
                            onBlur: () => handleBlur("birth_date"),
                          },
                        }}
                      />
                    </LocalizationProvider>
                  </Grid>
                </Grid>
              </Box>

              <Divider />

              {/* Organization Section */}
              <Box>
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 1.25 }}
                >
                  Organization
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      label="Employee number"
                      value={values.employee_number}
                      onChange={(e) => handleFieldChange("employee_number", e.target.value)}
                      onBlur={() => handleBlur("employee_number")}
                      error={Boolean(errors.employee_number)}
                      helperText={errors.employee_number}
                      disabled={submitting}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      label="Position"
                      value={values.position}
                      onChange={(e) => handleFieldChange("position", e.target.value)}
                      onBlur={() => handleBlur("position")}
                      error={Boolean(errors.position)}
                      helperText={errors.position}
                      disabled={submitting}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      label="Office"
                      value={values.office}
                      onChange={(e) => handleFieldChange("office", e.target.value)}
                      onBlur={() => handleBlur("office")}
                      error={Boolean(errors.office)}
                      helperText={errors.office}
                      disabled={submitting}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      label="Division"
                      value={values.division}
                      onChange={(e) => handleFieldChange("division", e.target.value)}
                      onBlur={() => handleBlur("division")}
                      error={Boolean(errors.division)}
                      helperText={errors.division}
                      disabled={submitting}
                    />
                  </Grid>
                </Grid>
              </Box>

              <Divider />

              {/* Account Section */}
              <Box>
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 1.25 }}
                >
                  Account
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      label="Username"
                      value={values.username}
                      onChange={(e) => handleFieldChange("username", e.target.value)}
                      onBlur={() => handleBlur("username")}
                      error={Boolean(errors.username)}
                      helperText={
                        mode === "edit"
                          ? "Username cannot be changed after creation."
                          : errors.username || "3–32 lowercase letters, numbers, ., _, or -"
                      }
                      disabled={submitting || mode === "edit"}
                      slotProps={{
                        htmlInput: {
                          readOnly: mode === "edit",
                          autoCapitalize: "none",
                          autoCorrect: "off",
                        },
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      fullWidth
                      required
                      type="email"
                      label="Email address"
                      value={values.email}
                      onChange={(e) => handleFieldChange("email", e.target.value)}
                      onBlur={() => handleBlur("email")}
                      error={Boolean(errors.email)}
                      helperText={errors.email}
                      disabled={submitting}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      select
                      fullWidth
                      required
                      label="Role"
                      value={values.system_role}
                      onChange={(e) =>
                        handleFieldChange("system_role", e.target.value as AssignableRole)
                      }
                      disabled={submitting || roleDisabled}
                      helperText={
                        editingSelf
                          ? "You can't change your own role."
                          : permissions && !permissions.changeRole.allowed
                          ? permissions.changeRole.reason
                          : undefined
                      }
                    >
                      <MenuItem value="Admin">Admin Officer</MenuItem>
                      <MenuItem value="Staff">Staff</MenuItem>
                    </TextField>
                  </Grid>

                  {mode === "create" ? (
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        required
                        type={showPassword ? "text" : "password"}
                        label="Initial password"
                        value={values.password}
                        onChange={(e) => handleFieldChange("password", e.target.value)}
                        onBlur={() => handleBlur("password")}
                        error={Boolean(errors.password)}
                        helperText={passwordHelperText}
                        disabled={submitting}
                        slotProps={{
                          input: {
                            endAdornment: (
                              <InputAdornment position="end">
                                <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                                  <Button
                                    size="small"
                                    variant="text"
                                    onClick={handleGeneratePassword}
                                    disabled={submitting}
                                    sx={{ minWidth: "auto", px: 1, fontSize: "0.75rem" }}
                                  >
                                    Generate
                                  </Button>
                                  <IconButton
                                    size="small"
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    disabled={submitting}
                                  >
                                    {showPassword ? (
                                      <VisibilityOffOutlinedIcon fontSize="small" />
                                    ) : (
                                      <VisibilityOutlinedIcon fontSize="small" />
                                    )}
                                  </IconButton>
                                </Stack>
                              </InputAdornment>
                            ),
                          },
                        }}
                      />
                    </Grid>
                  ) : (
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        select
                        fullWidth
                        label="Account status"
                        value={values.account_status}
                        onChange={(e) =>
                          handleFieldChange("account_status", e.target.value as AccountStatus)
                        }
                        disabled={submitting || statusDisabled}
                        helperText={
                          statusDisabled && permissions
                            ? user?.account_status === "active"
                              ? permissions.disable.reason
                              : permissions.enable.reason
                            : undefined
                        }
                      >
                        <MenuItem value="active">Active</MenuItem>
                        <MenuItem value="disabled">Disabled</MenuItem>
                      </TextField>
                    </Grid>
                  )}
                </Grid>
              </Box>
            </Stack>
          </DialogContent>

          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={requestClose} disabled={submitting} color="inherit">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={submitting}
              startIcon={
                submitting ? <CircularProgress size={16} color="inherit" /> : undefined
              }
            >
              {mode === "create" ? "Create user" : "Save changes"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Unsaved Changes Confirmation Dialog */}
      <Dialog
        open={discardPromptOpen}
        onClose={() => setDiscardPromptOpen(false)}
        maxWidth="xs"
        fullWidth
        aria-labelledby="discard-changes-dialog-title"
      >
        <DialogTitle id="discard-changes-dialog-title" sx={{ fontWeight: 700 }}>
          Discard changes?
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            You have unsaved changes. Closing this form will discard them.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            autoFocus
            color="inherit"
            onClick={() => setDiscardPromptOpen(false)}
          >
            Keep editing
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              setDiscardPromptOpen(false);
              onClose();
            }}
          >
            Discard
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
