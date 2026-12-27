import type { ExecutionContext } from '@wyatt/kernel';

type OfferedTerms = {
  product: string;
  unitPriceMinor: number;
  currency: string;
  deliveryDate: string;
};

export type PublishOrderOfferInput = OfferedTerms & { offerId: string; availableQuantity: number; description?: string };
export type CheckOrderAvailabilityInput = { offerId: string; quantity: number; requestedDeliveryDate: string };

type AvailableOrderOption = OfferedTerms & { offerId: string; status: 'option' };

export type OrderAvailability = Pick<CheckOrderAvailabilityInput, 'quantity' | 'requestedDeliveryDate'> & (
  | { status: 'available_for_confirmation' }
  | { status: 'unavailable'; reason: 'insufficient_supply' | 'delivery_date_unavailable'; alternative: AvailableOrderOption | null }
);

export type ConfirmCustomerOrderInput = {
  offerId: string;
  orderReference: string;
  customerPrincipalId: string;
  quantity: number;
};
export type ConfirmedCustomerOrder = OfferedTerms & {
  orderReference: string;
  quantity: number;
  status: 'confirmed';
};

export type CustomerOrder = Omit<ConfirmedCustomerOrder, 'status'> & {
  status: ConfirmedCustomerOrder['status'] | 'fulfillment_started' | 'delivery_failed';
};

export type ConfirmedOrderForFulfillment = Pick<CustomerOrder,
  'orderReference' | 'product' | 'quantity' | 'deliveryDate' | 'status'>;

export type ReportOrderCapacityConstraintInput = {
  orderReference: string;
  reason: string;
  proposedDeliveryDate?: string;
};

export type OrderCapacityReview = {
  orderReference: string;
  reason: string;
  proposedDeliveryDate: string | null;
  agreedDeliveryDate: string;
  status: 'pending_customer_review';
  reportedAt: Date;
};

export type FailedDeliveryAttemptInput = {
  orderReference: string;
  attemptReference: string;
  reason: string;
  nextAction: string;
};

export type FailedDeliveryAttempt = FailedDeliveryAttemptInput & { reportedAt: Date };

export type RequestCustomerOrderChangeInput = {
  orderReference: string;
  requestReference: string;
  requestedQuantity?: number;
  requestedDeliveryDate?: string;
};

export type CustomerOrderChangeReceipt = {
  orderReference: string;
  requestReference: string;
  status: 'pending_review';
};

export type CustomerOrderChangeReview = Omit<CustomerOrderChangeReceipt, 'status'> & {
  status: CustomerOrderChangeReceipt['status'] | 'approved' | 'applied';
  requestedQuantity: number | null;
  requestedDeliveryDate: string | null;
  requestedAt: Date;
  acceptedOrder: CustomerOrder;
};

export type AppliedCustomerOrderChange = {
  orderReference: string;
  requestReference: string;
  superseded: { quantity: number; deliveryDate: string };
  revised: { quantity: number; deliveryDate: string };
  appliedAt: Date;
};

export interface CustomerOrdersRepository {
  publish(context: ExecutionContext, input: PublishOrderOfferInput): Promise<boolean>;
  readAvailability(context: ExecutionContext, input: CheckOrderAvailabilityInput): Promise<{
    availableQuantity: number; deliveryDate: string; alternative: AvailableOrderOption | null;
  } | undefined>;
  confirm(context: ExecutionContext, input: ConfirmCustomerOrderInput): Promise<
    { order: ConfirmedCustomerOrder } | { code: 'not_found' | 'conflict' | 'insufficient_supply' }
  >;
  reportCapacityConstraint(context: ExecutionContext, input: ReportOrderCapacityConstraintInput): Promise<'recorded' | 'not_found' | 'conflict'>;
  readCapacityReview(context: ExecutionContext, orderReference: string): Promise<OrderCapacityReview | undefined>;
  startFulfillment(context: ExecutionContext, orderReference: string): Promise<boolean>;
  recordFailedAttempt(context: ExecutionContext, input: FailedDeliveryAttemptInput): Promise<'recorded' | 'not_found' | 'conflict'>;
  readFailedAttempt(context: ExecutionContext, attemptReference: string): Promise<FailedDeliveryAttempt | undefined>;
  requestChange(context: ExecutionContext, input: RequestCustomerOrderChangeInput): Promise<'recorded' | 'not_found' | 'conflict'>;
  readChangeForReview(context: ExecutionContext, requestReference: string): Promise<CustomerOrderChangeReview | undefined>;
  approveChange(context: ExecutionContext, requestReference: string): Promise<boolean>;
  applyChange(context: ExecutionContext, requestReference: string): Promise<'applied' | 'not_found' | 'conflict' | 'insufficient_supply'>;
  readAppliedChange(context: ExecutionContext, requestReference: string): Promise<AppliedCustomerOrderChange | undefined>;
  read(context: ExecutionContext, orderReference: string, audience: 'customer' | 'fulfillment'): Promise<CustomerOrder | undefined>;
}

