import { z } from "zod";

import {
  attendanceService,
  attendanceServiceErrorResponse,
  firstForwardedIp,
} from "@/lib/attendance/service";
import { getCurrentSession } from "@/lib/auth/session";

const activationSchema = z.object({
  semesterId: z.string().uuid(),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  groupName: z.enum(["G1", "G2"]).optional(),
  beforeClass: z.boolean().optional(),
  registrationPermit: z.string().max(1500).optional(),
  token: z.string().regex(/^(?:[0-9a-f]{64}|[0-9]{4})$/u).optional(),
  studentId: z.string().trim().min(1).max(100),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const parsed = activationSchema.safeParse(await request.json());
    if (!parsed.success) {
      const messages: Record<string, string> = {
        email: "Shkruaj një email të vlefshëm të fakultetit ose privat.",
        firstName: "Shkruaj emrin tënd.",
        lastName: "Shkruaj mbiemrin tënd.",
        studentId: "Shkruaj numrin e indeksit (Student ID).",
        groupName: "Zgjidh grupin G1 ose G2.",
        semesterId: "Semestri nuk u zgjodh. Rifresko faqen dhe provo përsëri.",
      };
      const field = String(parsed.error.issues[0]?.path[0] ?? "");
      return invalidRequest(messages[field] ?? "Kontrollo fushat e formularit dhe provo përsëri.");
    }
    const result = await attendanceService.activateRoster(
      await getCurrentSession(),
      parsed.data,
      firstForwardedIp(request),
    );
    return Response.json(result);
  } catch (error) {
    return attendanceServiceErrorResponse(error);
  }
}

function invalidRequest(message = "Invalid request"): Response {
  return Response.json(
    { error: { code: "invalid_request", message } },
    { status: 400 },
  );
}
