import { z } from "zod";
import { LIMITS } from "./constants.js";

const displayName = z
  .string()
  .trim()
  .min(LIMITS.displayName.min, "Nama min. 2 karakter")
  .max(LIMITS.displayName.max, "Nama maks. 100 karakter");

const password = z
  .string()
  .min(LIMITS.password.min, "Password min. 8 karakter")
  .max(LIMITS.password.max, "Password maks. 72 karakter");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(LIMITS.username.min, "Username min. 3 karakter")
  .max(LIMITS.username.max, "Username maks. 50 karakter")
  .regex(/^[a-z0-9._-]+$/, "Username hanya boleh huruf, angka, titik, garis bawah, atau strip");

export const emailSchema = z.string().trim().toLowerCase().email("Format email tidak valid");
export const uuidSchema = z.string().uuid("ID tidak valid");

export const registerAdminSchema = z.object({
  email: emailSchema,
  password,
  displayName,
});
export type RegisterAdminInput = z.infer<typeof registerAdminSchema>;

export const loginAdminSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password wajib diisi"),
});
export type LoginAdminInput = z.infer<typeof loginAdminSchema>;

export const loginMemberSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1, "Password wajib diisi"),
});
export type LoginMemberInput = z.infer<typeof loginMemberSchema>;

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email atau username wajib diisi")
    .refine(
      (value) =>
        value.includes("@")
          ? emailSchema.safeParse(value).success
          : usernameSchema.safeParse(value).success,
      "Format email atau username tidak valid",
    ),
  password: z.string().min(1, "Password wajib diisi"),
  rememberMe: z.boolean().optional().default(true),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Password sekarang wajib diisi"),
  newPassword: password,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const updateProfileSchema = z.object({
  displayName,
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const groupNameSchema = z
  .string()
  .trim()
  .min(LIMITS.groupName.min, "Group name must be at least 2 characters")
  .max(LIMITS.groupName.max, "Group name must be at most 100 characters");

export const createGroupSchema = z.object({
  name: groupNameSchema,
});
export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const bulkMemberRowSchema = z.object({
  username: usernameSchema,
  password,
  displayName,
});
export type BulkMemberRow = z.infer<typeof bulkMemberRowSchema>;

export const bulkMembersSchema = z.object({
  members: z
    .array(bulkMemberRowSchema)
    .min(1, "Add at least one account")
    .max(LIMITS.bulkMembers, "At most 50 accounts per batch"),
});
export type BulkMembersInput = z.infer<typeof bulkMembersSchema>;

export const memberRoleSchema = z.object({
  role: z.enum(["mod", "member"]),
});
export type MemberRoleInput = z.infer<typeof memberRoleSchema>;

export const memberStatusSchema = z.object({
  isDisabled: z.boolean(),
});
export type MemberStatusInput = z.infer<typeof memberStatusSchema>;

export const resetMemberPasswordSchema = z.object({
  newPassword: password,
});
export type ResetMemberPasswordInput = z.infer<typeof resetMemberPasswordSchema>;

export const mapsUrlSchema = z
  .string()
  .trim()
  .max(LIMITS.mapsUrl, "URL terlalu panjang")
  .refine((value) => {
    try {
      const url = new URL(value);
      if (!/^https?:$/.test(url.protocol)) return false;
      const host = url.hostname.toLowerCase();
      return (
        host === "maps.app.goo.gl" ||
        host === "goo.gl" ||
        host === "maps.google.com" ||
        /(^|\.)google\.[a-z.]+$/.test(host)
      );
    } catch {
      return false;
    }
  }, "Gunakan link Google Maps yang valid");

const isoDate = z
  .string()
  .datetime({ offset: true, message: "Format tanggal tidak valid" })
  .or(z.string().datetime({ message: "Format tanggal tidak valid" }));

const storeNameSchema = z
  .string()
  .trim()
  .min(LIMITS.storeName.min, "Nama tempat min. 2 karakter")
  .max(LIMITS.storeName.max, "Nama tempat maks. 150 karakter");

export const voteOptionSchema = z.object({
  name: storeNameSchema,
  mapsUrl: mapsUrlSchema,
});
export type VoteOptionInput = z.infer<typeof voteOptionSchema>;

const voteOptionsSchema = z
  .array(voteOptionSchema)
  .min(2, "Add at least 2 places")
  .max(10, "At most 10 places")
  .superRefine((options, ctx) => {
    const seen = new Set<string>();
    options.forEach((option, index) => {
      const key = option.name.trim().toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Place names must be unique",
          path: [index, "name"],
        });
      }
      seen.add(key);
    });
  });

export const createVoteSchema = z.object({
  options: voteOptionsSchema,
  voteDeadline: isoDate,
});
export type CreateVoteInput = z.infer<typeof createVoteSchema>;

export const updateVoteSchema = z.object({
  options: voteOptionsSchema.optional(),
  voteDeadline: isoDate.optional(),
});
export type UpdateVoteInput = z.infer<typeof updateVoteSchema>;

export const castBallotSchema = z.object({
  optionId: z.string().trim().min(1, "Pick a place first"),
});
export type CastBallotInput = z.infer<typeof castBallotSchema>;

export const uploadVoteMenuSchema = z.object({
  menuText: z
    .string()
    .trim()
    .max(LIMITS.menuText, "Menu text is too long")
    .optional()
    .or(z.literal("")),
  orderDeadline: isoDate,
});
export type UploadVoteMenuInput = z.infer<typeof uploadVoteMenuSchema>;

export const startRunoffSchema = z.object({
  voteDeadline: isoDate,
});
export type StartRunoffInput = z.infer<typeof startRunoffSchema>;

export const extendOrderDeadlineSchema = z.object({
  orderDeadline: isoDate,
});
export type ExtendOrderDeadlineInput = z.infer<typeof extendOrderDeadlineSchema>;

export const itemTypeSchema = z.enum(["food", "drink"]);

export const orderItemSchema = z.object({
  itemType: itemTypeSchema,
  name: z
    .string()
    .trim()
    .min(1, "Item name is required")
    .max(LIMITS.itemName, "Item name must be at most 150 characters"),
  qty: z
    .number()
    .int("Quantity must be a whole number")
    .min(LIMITS.qty.min, "Quantity must be at least 1")
    .max(LIMITS.qty.max, "Quantity must be at most 99"),
  note: z.string().trim().max(LIMITS.itemNote, "Note must be at most 255 characters").optional().or(z.literal("")),
});
export type OrderItemInput = z.infer<typeof orderItemSchema>;

export const submitOrderSchema = z.object({
  items: z
    .array(orderItemSchema)
    .min(1, "Add at least one item")
    .max(LIMITS.itemsPerOrder, "At most 25 items per order"),
});
export type SubmitOrderInput = z.infer<typeof submitOrderSchema>;

export const summaryItemSchema = z.object({
  itemType: itemTypeSchema,
  name: z.string().trim().min(1).max(LIMITS.itemName),
  totalQty: z.number().int().min(1).max(9999),
});
export type SummaryItemInput = z.infer<typeof summaryItemSchema>;

export const saveManualSummarySchema = z.object({
  items: z.array(summaryItemSchema).min(1, "At least one item").max(200),
});
export type SaveManualSummaryInput = z.infer<typeof saveManualSummarySchema>;

export const billPriceSchema = z.object({
  itemType: itemTypeSchema,
  name: z.string().trim().min(1).max(LIMITS.itemName),
  price: z
    .number()
    .int("Price must be a whole number")
    .min(0, "Price cannot be negative")
    .max(LIMITS.price, "Price is too large"),
});
export type BillPriceInput = z.infer<typeof billPriceSchema>;

export const billSubsidySchema = z.object({
  userId: uuidSchema,
  subsidy: z.number().int().min(0).max(LIMITS.subsidy).default(0),
});
export type BillSubsidyInput = z.infer<typeof billSubsidySchema>;

export const serviceChargeTypeSchema = z.enum(["percent", "fixed"]);

export const createBillSchema = z
  .object({
    prices: z.array(billPriceSchema).min(1, "Add at least one price").max(200),
    subsidies: z.array(billSubsidySchema).max(200).default([]),
    taxPercent: z.number().min(0, "Pajak tidak boleh negatif").max(LIMITS.taxPercent, "Pajak maks. 100%").default(0),
    taxType: serviceChargeTypeSchema.default("percent"),
    taxValue: z.number().min(0, "Pajak tidak boleh negatif").optional(),
    serviceChargeLabel: z
      .string()
      .trim()
      .max(LIMITS.serviceChargeLabel, "Nama biaya maks. 100 karakter")
      .optional(),
    serviceChargeType: serviceChargeTypeSchema.default("percent"),
    serviceChargeValue: z.number().min(0, "Biaya lain-lain tidak boleh negatif").default(0),
  })
  .superRefine((data, ctx) => {
    const effectiveTaxValue = data.taxValue ?? data.taxPercent;
    if (data.taxType === "percent" && effectiveTaxValue > LIMITS.taxPercent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pajak persen maks. 100%",
        path: ["taxValue"],
      });
    }
    if (data.taxType === "fixed" && effectiveTaxValue > LIMITS.taxFixed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Nominal pajak terlalu besar",
        path: ["taxValue"],
      });
    }
    if (data.serviceChargeType === "percent" && data.serviceChargeValue > LIMITS.serviceChargePercent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Biaya lain-lain persen maks. 100%",
        path: ["serviceChargeValue"],
      });
    }
    if (
      data.serviceChargeType === "fixed" &&
      data.serviceChargeValue > LIMITS.serviceChargeFixed
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Nominal biaya lain-lain terlalu besar",
        path: ["serviceChargeValue"],
      });
    }
  });
export type CreateBillInput = z.infer<typeof createBillSchema>;

export const billPaymentStatusSchema = z.object({
  isPaid: z.boolean(),
});
export type BillPaymentStatusInput = z.infer<typeof billPaymentStatusSchema>;

export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export const createPlaceRequestSchema = z.object({
  name: storeNameSchema,
  mapsUrl: mapsUrlSchema,
  contact: z
    .string()
    .trim()
    .max(LIMITS.placeContact, "Kontak maks. 120 karakter")
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});
export type CreatePlaceRequestInput = z.infer<typeof createPlaceRequestSchema>;

export const reviewPlaceRequestSchema = z.object({
  status: z.enum(["approved", "rejected"]),
});
export type ReviewPlaceRequestInput = z.infer<typeof reviewPlaceRequestSchema>;
