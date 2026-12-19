import type { NextApiRequest, NextApiResponse } from "next";
import { createClient } from "@supabase/supabase-js";
import { SizeType } from "@/constants/designMinYards";
import { validateYards, YardageValidationError } from "@/lib/validateYards";

interface CreateOrderBody {
  customer_id: string;
  vendor_id: string;
  fabric_id: string;
  design: string;
  size_type: SizeType;
  yards_ordered: number;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: "Server configuration error." });
  }

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return res.status(401).json({ error: "Authentication required." });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser(token);

  if (authErr || !user) {
    return res.status(401).json({ error: "Invalid or expired session token." });
  }

  const body = req.body as Partial<CreateOrderBody>;
  const { vendor_id, fabric_id, design, size_type, yards_ordered } = body;
  const customer_id = user.id;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!vendor_id || !fabric_id || !design || !size_type) {
    return res.status(400).json({
      error:
        "Missing required fields: vendor_id, fabric_id, design, and size_type are required.",
    });
  }

  if (!UUID_RE.test(vendor_id) || !UUID_RE.test(fabric_id)) {
    return res.status(400).json({
      error: "Invalid vendor_id or fabric_id format.",
    });
  }

  if (size_type !== "adult" && size_type !== "child") {
    return res.status(400).json({
      error: 'Invalid size_type: expected "adult" or "child".',
    });
  }

  let validatedYards: number;
  try {
    validatedYards = validateYards(design, size_type, Number(yards_ordered));
  } catch (err) {
    if (err instanceof YardageValidationError) {
      return res.status(err.statusCode).json({
        error: err.message,
        minimum_yards: err.minimumYards,
      });
    }
    return res.status(422).json({
      error: err instanceof Error ? err.message : "Invalid yardage value.",
    });
  }

  const { data, error } = await supabase
    .from("orders")
    .insert({
      customer_id,
      vendor_id,
      fabric_id,
      design,
      size_type,
      yards_ordered: validatedYards,
      status: "pending_payment",
    })
    .select()
    .single();

  if (error) {
    console.error("[pages/api/orders] Insert failed:", error.message);
    return res.status(500).json({
      error: "Failed to create order.",
    });
  }

  return res.status(201).json({ order: data });
}
