import { ApiError } from "@/lib/api";
import type {
  AccountStatus,
  CreateUserPayload,
  ManagedUser,
  UpdateUserPayload,
} from "@/lib/userManagementApi";

/**
 * Dev-only failure injection switch. Never expose in the UI.
 * Flip to `true` (or call `setMockFailNext(true)`) to make the next mock API
 * request throw an `ApiError(500, ...)` for testing error & Retry states.
 */
export let MOCK_FAIL_NEXT = false;

export function setMockFailNext(enabled: boolean): void {
  MOCK_FAIL_NEXT = enabled;
}

function consumeFailNext(): boolean {
  if (!MOCK_FAIL_NEXT) return false;
  MOCK_FAIL_NEXT = false;
  return true;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * HOUR_MS).toISOString();
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

const PASSWORD_CHARSET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_";

/**
 * Generates a cryptographically strong random password of the requested length
 * (defaults to 16 characters) using `crypto.getRandomValues`.
 */
export function generateSecurePassword(length = 16): string {
  const bytes = new Uint32Array(length);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * PASSWORD_CHARSET.length);
    }
  }
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += PASSWORD_CHARSET[bytes[i] % PASSWORD_CHARSET.length];
  }
  return result;
}

function createSeedUsers(): ManagedUser[] {
  return [
    // 1. Seeded Super Admin (matches seed.py 'developer')
    {
      id: 1,
      username: "developer",
      email: "developer@example.com",
      first_name: "Alex",
      middle_name: "Dev",
      last_name: "Morgan",
      birth_date: "1992-05-15",
      employee_number: "DEV-0001",
      position: "Lead Systems Engineer",
      office: "IT & Systems Directorate",
      division: "Core Infrastructure",
      account_status: "active",
      is_active: true,
      is_superuser: true,
      system_role: "Admin",
      system_role_id: 1,
      created_at: daysAgoIso(420),
      updated_at: daysAgoIso(14),
      last_login: hoursAgoIso(1),
    },
    // 2. Second Super Admin
    {
      id: 2,
      username: "admin",
      email: "chief.systems@gov-archive.ph",
      first_name: "René",
      middle_name: "Castañeda",
      last_name: "Peñaflor",
      birth_date: "1985-11-08",
      employee_number: "SYS-0002",
      position: "Director of Information Systems",
      office: "IT & Systems Directorate",
      division: "Enterprise Security",
      account_status: "active",
      is_active: true,
      is_superuser: true,
      system_role: "Admin",
      system_role_id: 1,
      created_at: daysAgoIso(410),
      updated_at: daysAgoIso(30),
      last_login: hoursAgoIso(4),
    },
    // 3. Seeded Admin Officer (matches seed.py 'admin_user' for "You" rule testing)
    {
      id: 3,
      username: "admin_user",
      email: "admin.user@example.com",
      first_name: "Marcus",
      middle_name: "V.",
      last_name: "Vance",
      birth_date: "1990-03-22",
      employee_number: "ADM-0002",
      position: "Administrative Officer",
      office: "City Administrator Office",
      division: "Records & Compliance",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Admin",
      system_role_id: 1,
      created_at: daysAgoIso(360),
      updated_at: daysAgoIso(5),
      last_login: hoursAgoIso(0.5),
    },
    // 4. Admin Officer - leading zeros in employee_number ("00042")
    {
      id: 4,
      username: "jdelacruz",
      email: "juan.delacruz@gov-archive.ph",
      first_name: "Juan",
      middle_name: "Santos",
      last_name: "Dela Cruz",
      birth_date: "1988-07-19",
      employee_number: "00042",
      position: "Senior Records Officer",
      office: "Department of Public Records",
      division: "Archival Operations",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Admin",
      system_role_id: 1,
      created_at: daysAgoIso(300),
      updated_at: daysAgoIso(12),
      last_login: hoursAgoIso(3),
    },
    // 5. Admin Officer - diacritics (ñ, é)
    {
      id: 5,
      username: "jmontano",
      email: "jose.montano@gov-archive.ph",
      first_name: "José",
      middle_name: "Niño",
      last_name: "Montaño",
      birth_date: "1983-02-14",
      employee_number: "ADM-0104",
      position: "Chief Legal Archivist",
      office: "Office of Legal Affairs",
      division: "Directives & Issuances",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Admin",
      system_role_id: 1,
      created_at: daysAgoIso(275),
      updated_at: null,
      last_login: daysAgoIso(1),
    },
    // 6. Admin Officer - empty middle_name
    {
      id: 6,
      username: "mreyes_hr",
      email: "marisol.reyes@gov-archive.ph",
      first_name: "Marisol",
      middle_name: "",
      last_name: "Bautista",
      birth_date: "1989-09-30",
      employee_number: "ADM-0118",
      position: "Human Resources Admin Officer",
      office: "Human Resources Management Office",
      division: "Personnel Records",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Admin",
      system_role_id: 1,
      created_at: daysAgoIso(240),
      updated_at: daysAgoIso(20),
      last_login: hoursAgoIso(9),
    },
    // 7. Admin Officer - created today, never signed in
    {
      id: 7,
      username: "clara.villanueva",
      email: "clara.villanueva@gov-archive.ph",
      first_name: "Clara",
      middle_name: "Isabel",
      last_name: "Villanueva",
      birth_date: "1991-06-11",
      employee_number: "ADM-0205",
      position: "Records Compliance Officer",
      office: "City Administrator Office",
      division: "Audit Liaison",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Admin",
      system_role_id: 1,
      created_at: hoursAgoIso(2),
      updated_at: null,
      last_login: null,
    },
    // 8. Admin Officer - disabled (consistent flags)
    {
      id: 8,
      username: "rsoriano_prev",
      email: "roberto.soriano@gov-archive.ph",
      first_name: "Roberto",
      middle_name: "M.",
      last_name: "Soriano",
      birth_date: "1976-12-03",
      employee_number: "ADM-0019",
      position: "Former Division Chief",
      office: "Budget & Treasury Office",
      division: "Fiscal Archives",
      account_status: "disabled",
      is_active: false,
      is_superuser: false,
      system_role: "Admin",
      system_role_id: 1,
      created_at: daysAgoIso(500),
      updated_at: daysAgoIso(45),
      last_login: daysAgoIso(46),
    },
    // 9. Seeded Staff user (matches seed.py 'staff_user')
    {
      id: 9,
      username: "staff_user",
      email: "staff.user@example.com",
      first_name: "Elena",
      middle_name: "R.",
      last_name: "Reyes",
      birth_date: "1994-04-27",
      employee_number: "STF-0001",
      position: "Records Staff Specialist",
      office: "Department of Public Records",
      division: "General Archive Division",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(320),
      updated_at: daysAgoIso(10),
      last_login: hoursAgoIso(6),
    },
    // 10. Staff - 60+ char name, email, and office (truncation + Tooltip edge case)
    {
      id: 10,
      username: "mc.christopher.delosreyes",
      email:
        "maria.concepcion.christopher.delosreyes.archival.services@metropolitan-public-records.gov.ph",
      first_name: "María Concepción",
      middle_name: "Esperanza Guadalupe",
      last_name: "De Los Reyes-Villavicencio-Mendoza",
      birth_date: "1986-08-18",
      employee_number: "STF-0098",
      position: "Principal Document Classification & Preservation Analyst",
      office:
        "Office of Inter-Departmental Archival Preservation, Digitization & Public Access Services",
      division: "Special Historical Collections",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(210),
      updated_at: daysAgoIso(3),
      last_login: hoursAgoIso(14),
    },
    // 11. Staff - disabled WITH is_active: true mismatch (edge case)
    {
      id: 11,
      username: "p.alcantara",
      email: "paolo.alcantara@gov-archive.ph",
      first_name: "Paolo",
      middle_name: "D.",
      last_name: "Alcantara",
      birth_date: "1993-01-25",
      employee_number: "STF-0112",
      position: "Scanning Technician",
      office: "Department of Public Records",
      division: "Digitization Unit",
      account_status: "disabled",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(260),
      updated_at: daysAgoIso(7),
      last_login: daysAgoIso(9),
    },
    // 12. Staff - disabled (consistent flags)
    {
      id: 12,
      username: "t.navarro",
      email: "teresa.navarro@gov-archive.ph",
      first_name: "Teresa",
      middle_name: "",
      last_name: "Navarro",
      birth_date: "1981-10-12",
      employee_number: "STF-0077",
      position: "Records Clerk II",
      office: "Budget & Treasury Office",
      division: "Disbursement Vouchers",
      account_status: "disabled",
      is_active: false,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(390),
      updated_at: daysAgoIso(60),
      last_login: daysAgoIso(62),
    },
    // 13. Staff - empty division edge case
    {
      id: 13,
      username: "d.santos",
      email: "diego.santos@gov-archive.ph",
      first_name: "Diego",
      middle_name: "L.",
      last_name: "Santos",
      birth_date: "1995-03-09",
      employee_number: "STF-0145",
      position: "Field Liaison Officer",
      office: "City Administrator Office",
      division: "",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(185),
      updated_at: null,
      last_login: daysAgoIso(2),
    },
    // 14. Staff - empty office & division edge case
    {
      id: 14,
      username: "k.mendoza",
      email: "karen.mendoza@gov-archive.ph",
      first_name: "Karen",
      middle_name: "",
      last_name: "Mendoza",
      birth_date: "1997-07-04",
      employee_number: "STF-0211",
      position: "Project Archival Fellow",
      office: "",
      division: "",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(15),
      updated_at: null,
      last_login: null,
    },
    // 15. Staff - active
    {
      id: 15,
      username: "a.lim",
      email: "andrea.lim@gov-archive.ph",
      first_name: "Andrea",
      middle_name: "Tan",
      last_name: "Lim",
      birth_date: "1990-11-29",
      employee_number: "STF-0120",
      position: "Legal Researcher",
      office: "Office of Legal Affairs",
      division: "Ordinances & Resolutions",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(170),
      updated_at: daysAgoIso(22),
      last_login: hoursAgoIso(5),
    },
    // 16. Staff - active
    {
      id: 16,
      username: "b.oquendo",
      email: "benjamin.oquendo@gov-archive.ph",
      first_name: "Benjamín",
      middle_name: "R.",
      last_name: "Oquendo",
      birth_date: "1984-05-16",
      employee_number: "STF-0126",
      position: "Budget Analyst III",
      office: "Budget & Treasury Office",
      division: "Annual Appropriations",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(160),
      updated_at: null,
      last_login: daysAgoIso(3),
    },
    // 17. Staff - active
    {
      id: 17,
      username: "c.garcia",
      email: "camille.garcia@gov-archive.ph",
      first_name: "Camille",
      middle_name: "Anne",
      last_name: "Garcia",
      birth_date: "1996-02-21",
      employee_number: "STF-0133",
      position: "Metadata Indexing Specialist",
      office: "Department of Public Records",
      division: "Archival Operations",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(145),
      updated_at: daysAgoIso(11),
      last_login: hoursAgoIso(2),
    },
    // 18. Staff - active
    {
      id: 18,
      username: "e.pascual",
      email: "eduardo.pascual@gov-archive.ph",
      first_name: "Eduardo",
      middle_name: "",
      last_name: "Pascual",
      birth_date: "1987-09-02",
      employee_number: "STF-0139",
      position: "Procurement Records Officer",
      office: "General Services Office",
      division: "Bids & Awards Archive",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(132),
      updated_at: null,
      last_login: daysAgoIso(4),
    },
    // 19. Staff - active
    {
      id: 19,
      username: "f.tolentino",
      email: "fatima.tolentino@gov-archive.ph",
      first_name: "Fatima",
      middle_name: "G.",
      last_name: "Tolentino",
      birth_date: "1992-08-14",
      employee_number: "STF-0148",
      position: "HR Documentation Analyst",
      office: "Human Resources Management Office",
      division: "Personnel Records",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(121),
      updated_at: null,
      last_login: hoursAgoIso(19),
    },
    // 20. Staff - active
    {
      id: 20,
      username: "g.aquino",
      email: "gabriel.aquino@gov-archive.ph",
      first_name: "Gabriel",
      middle_name: "S.",
      last_name: "Aquino",
      birth_date: "1989-01-17",
      employee_number: "STF-0152",
      position: "Systems Support Specialist",
      office: "IT & Systems Directorate",
      division: "Helpdesk & Provisioning",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(112),
      updated_at: daysAgoIso(18),
      last_login: hoursAgoIso(8),
    },
    // 21. Staff - active
    {
      id: 21,
      username: "h.castillo",
      email: "hannah.castillo@gov-archive.ph",
      first_name: "Hannah",
      middle_name: "Mae",
      last_name: "Castillo",
      birth_date: "1998-06-05",
      employee_number: "STF-0159",
      position: "Junior Archivist",
      office: "Department of Public Records",
      division: "General Archive Division",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(98),
      updated_at: null,
      last_login: daysAgoIso(1),
    },
    // 22. Staff - active
    {
      id: 22,
      username: "i.ramos",
      email: "ian.ramos@gov-archive.ph",
      first_name: "Ian",
      middle_name: "C.",
      last_name: "Ramos",
      birth_date: "1991-12-28",
      employee_number: "STF-0164",
      position: "Property Custodian",
      office: "General Services Office",
      division: "Asset & Inventory Records",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(89),
      updated_at: null,
      last_login: daysAgoIso(6),
    },
    // 23. Staff - active
    {
      id: 23,
      username: "l.mercado",
      email: "lorenzo.mercado@gov-archive.ph",
      first_name: "Lorenzo",
      middle_name: "P.",
      last_name: "Mercado",
      birth_date: "1986-04-11",
      employee_number: "STF-0171",
      position: "Planning Officer II",
      office: "City Planning & Development Office",
      division: "Zoning & Land Use",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(76),
      updated_at: null,
      last_login: daysAgoIso(11),
    },
    // 24. Staff - active
    {
      id: 24,
      username: "n.fernandez",
      email: "nadine.fernandez@gov-archive.ph",
      first_name: "Nadine",
      middle_name: "",
      last_name: "Fernández",
      birth_date: "1993-10-19",
      employee_number: "STF-0178",
      position: "Compliance Documentation Clerk",
      office: "Office of Legal Affairs",
      division: "Directives & Issuances",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(64),
      updated_at: daysAgoIso(2),
      last_login: hoursAgoIso(11),
    },
    // 25. Staff - active
    {
      id: 25,
      username: "o.velasco",
      email: "oscar.velasco@gov-archive.ph",
      first_name: "Oscar",
      middle_name: "B.",
      last_name: "Velasco",
      birth_date: "1982-03-07",
      employee_number: "STF-0183",
      position: "Records Preservation Technician",
      office: "Department of Public Records",
      division: "Digitization Unit",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(52),
      updated_at: null,
      last_login: daysAgoIso(15),
    },
    // 26. Staff - active (pushes total past 25 so page 2 pagination works immediately!)
    {
      id: 26,
      username: "p.salazar",
      email: "patricia.salazar@gov-archive.ph",
      first_name: "Patricia",
      middle_name: "Joy",
      last_name: "Salazar",
      birth_date: "1995-07-23",
      employee_number: "STF-0190",
      position: "Public Information Assistant",
      office: "City Administrator Office",
      division: "Records & Compliance",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(41),
      updated_at: null,
      last_login: hoursAgoIso(21),
    },
    // 27. Staff - active
    {
      id: 27,
      username: "r.enriquez",
      email: "rafael.enriquez@gov-archive.ph",
      first_name: "Rafael",
      middle_name: "T.",
      last_name: "Enríquez",
      birth_date: "1990-05-01",
      employee_number: "STF-0195",
      position: "GIS & Maps Archivist",
      office: "City Planning & Development Office",
      division: "Zoning & Land Use",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(33),
      updated_at: null,
      last_login: daysAgoIso(5),
    },
    // 28. Staff - active
    {
      id: 28,
      username: "s.dizon",
      email: "sofia.dizon@gov-archive.ph",
      first_name: "Sofía",
      middle_name: "Lourdes",
      last_name: "Dizon",
      birth_date: "1996-11-15",
      employee_number: "STF-0201",
      position: "Accounting Clerk III",
      office: "Budget & Treasury Office",
      division: "Fiscal Archives",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(22),
      updated_at: null,
      last_login: daysAgoIso(2),
    },
    // 29. Staff - active
    {
      id: 29,
      username: "v.morales",
      email: "victor.morales@gov-archive.ph",
      first_name: "Victor",
      middle_name: "E.",
      last_name: "Morales",
      birth_date: "1988-08-30",
      employee_number: "STF-0207",
      position: "Document Intake Officer",
      office: "General Services Office",
      division: "Central Mail & Receiving",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(10),
      updated_at: null,
      last_login: hoursAgoIso(7),
    },
    // 30. Staff - active, never signed in
    {
      id: 30,
      username: "y.manalo",
      email: "yvette.manalo@gov-archive.ph",
      first_name: "Yvette",
      middle_name: "",
      last_name: "Manalo",
      birth_date: "1999-01-08",
      employee_number: "STF-0214",
      position: "Archival Intern",
      office: "Human Resources Management Office",
      division: "Training & Onboarding",
      account_status: "active",
      is_active: true,
      is_superuser: false,
      system_role: "Staff",
      system_role_id: 2,
      created_at: daysAgoIso(3),
      updated_at: null,
      last_login: null,
    },
  ];
}

let mockStore: ManagedUser[] = createSeedUsers();
let nextUserId = Math.max(...mockStore.map((u) => u.id)) + 1;

function cloneUser(user: ManagedUser): ManagedUser {
  return { ...user };
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function simulateRequest(signal?: AbortSignal): Promise<void> {
  await delay(300, signal);
  if (consumeFailNext()) {
    throw new ApiError(500, "Simulated server error while processing user request.");
  }
}

export async function mockListUsers(signal?: AbortSignal): Promise<ManagedUser[]> {
  await simulateRequest(signal);
  return [...mockStore]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map(cloneUser);
}

export async function mockCreateUser(payload: CreateUserPayload): Promise<ManagedUser> {
  await simulateRequest();

  const normalizedUsername = payload.username.trim().toLowerCase();
  const normalizedEmail = payload.email.trim().toLowerCase();

  const duplicate = mockStore.some(
    (u) =>
      u.username.toLowerCase() === normalizedUsername ||
      u.email.toLowerCase() === normalizedEmail
  );
  if (duplicate) {
    throw new ApiError(400, "Username or email already exists");
  }

  const systemRoleId = payload.system_role === "Admin" ? 1 : 2;
  const accountStatus: AccountStatus = payload.account_status ?? "active";
  const nowIso = new Date().toISOString();

  const created: ManagedUser = {
    id: nextUserId++,
    username: payload.username.trim(),
    email: payload.email.trim(),
    first_name: payload.first_name.trim(),
    middle_name: payload.middle_name.trim(),
    last_name: payload.last_name.trim(),
    birth_date: payload.birth_date.trim(),
    employee_number: payload.employee_number.trim(),
    position: payload.position.trim(),
    office: payload.office.trim(),
    division: payload.division.trim(),
    account_status: accountStatus,
    is_active: accountStatus === "active",
    is_superuser: false,
    system_role: payload.system_role,
    system_role_id: systemRoleId,
    created_at: nowIso,
    updated_at: null,
    last_login: null,
  };

  mockStore = [created, ...mockStore];
  return cloneUser(created);
}

export async function mockUpdateUser(
  id: number,
  payload: UpdateUserPayload
): Promise<ManagedUser> {
  await simulateRequest();

  const index = mockStore.findIndex((u) => u.id === id);
  if (index === -1) {
    throw new ApiError(404, "User not found");
  }

  const existing = mockStore[index];
  if (payload.email !== undefined) {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const emailTaken = mockStore.some(
      (u) => u.id !== id && u.email.toLowerCase() === normalizedEmail
    );
    if (emailTaken) {
      throw new ApiError(400, "Email address already exists");
    }
  }

  const nextRole = payload.system_role ?? existing.system_role;
  const nextRoleId =
    payload.system_role !== undefined
      ? payload.system_role === "Admin"
        ? 1
        : 2
      : existing.system_role_id;
  const nextStatus = payload.account_status ?? existing.account_status;

  const updated: ManagedUser = {
    ...existing,
    email: payload.email !== undefined ? payload.email.trim() : existing.email,
    first_name: payload.first_name !== undefined ? payload.first_name.trim() : existing.first_name,
    middle_name:
      payload.middle_name !== undefined ? payload.middle_name.trim() : existing.middle_name,
    last_name: payload.last_name !== undefined ? payload.last_name.trim() : existing.last_name,
    birth_date: payload.birth_date !== undefined ? payload.birth_date.trim() : existing.birth_date,
    employee_number:
      payload.employee_number !== undefined
        ? payload.employee_number.trim()
        : existing.employee_number,
    position: payload.position !== undefined ? payload.position.trim() : existing.position,
    office: payload.office !== undefined ? payload.office.trim() : existing.office,
    division: payload.division !== undefined ? payload.division.trim() : existing.division,
    system_role: nextRole,
    system_role_id: nextRoleId,
    account_status: nextStatus,
    is_active:
      payload.account_status !== undefined
        ? payload.account_status === "active"
        : existing.is_active,
    updated_at: new Date().toISOString(),
  };

  mockStore = mockStore.map((u) => (u.id === id ? updated : u));
  return cloneUser(updated);
}

export async function mockSetUserStatus(
  id: number,
  status: AccountStatus
): Promise<ManagedUser> {
  await simulateRequest();

  const existing = mockStore.find((u) => u.id === id);
  if (!existing) {
    throw new ApiError(404, "User not found");
  }

  const updated: ManagedUser = {
    ...existing,
    account_status: status,
    is_active: status === "active",
    updated_at: new Date().toISOString(),
  };

  mockStore = mockStore.map((u) => (u.id === id ? updated : u));
  return cloneUser(updated);
}

export async function mockResetUserPassword(
  id: number
): Promise<{ temporary_password: string }> {
  await simulateRequest();

  const existing = mockStore.find((u) => u.id === id);
  if (!existing) {
    throw new ApiError(404, "User not found");
  }

  return { temporary_password: generateSecurePassword(16) };
}

export async function mockRevokeUserSessions(id: number): Promise<{ revoked: number }> {
  await simulateRequest();

  const existing = mockStore.find((u) => u.id === id);
  if (!existing) {
    throw new ApiError(404, "User not found");
  }

  const revoked = Math.floor(Math.random() * 4);
  return { revoked };
}
