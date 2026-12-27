import { err, ok, type ExecutionContext } from '@wyatt/kernel';
import { fields, isCalendarDate, permitted, readId, readMessage, readText } from './validation.ts';
import type { OrderAvailability, CustomerOrdersRepository } from './customer-order-contracts.ts';
export * from './customer-order-contracts.ts';

function isQuantity(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= minimum && value <= 2_147_483_647;
}

export async function publishOrderOffer(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.offer.publish')) return err({ code: 'forbidden' });
  const data = fields(input);
  const offerId = readId(data.offerId);
  const product = readText(data.product, 300);
  const { availableQuantity, unitPriceMinor, currency, deliveryDate } = data;
  const description = readMessage(data.description, 4000);
  if (!offerId || !product || (data.description !== undefined && !description) || !isQuantity(availableQuantity, 0)
    || typeof unitPriceMinor !== 'number' || !Number.isSafeInteger(unitPriceMinor) || unitPriceMinor <= 0
    || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || !isCalendarDate(deliveryDate)
    || deliveryDate < context.now.toISOString().slice(0, 10)) {
    return err({ code: 'invalid_input' });
  }

  return await repository.publish(context, { offerId, product, availableQuantity, unitPriceMinor, currency, deliveryDate, description })
    ? ok(true as const) : err({ code: 'conflict' });
}

export async function checkOrderAvailability(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.confirm')) return err({ code: 'forbidden' });
  const data = fields(input);
  const offerId = readId(data.offerId);
  const { quantity, requestedDeliveryDate } = data;
  if (!offerId || !isQuantity(quantity, 1) || !isCalendarDate(requestedDeliveryDate)) return err({ code: 'invalid_input' });

  const offer = await repository.readAvailability(context, { offerId, quantity, requestedDeliveryDate });
  if (!offer) return err({ code: 'not_found' });

  const dateAvailable = offer.deliveryDate === requestedDeliveryDate && requestedDeliveryDate >= context.now.toISOString().slice(0, 10);
  if (dateAvailable && offer.availableQuantity >= quantity) {
    return ok<OrderAvailability>({ status: 'available_for_confirmation', quantity, requestedDeliveryDate });
  }
  return ok<OrderAvailability>({
    status: 'unavailable', quantity, requestedDeliveryDate,
    reason: dateAvailable ? 'insufficient_supply' : 'delivery_date_unavailable', alternative: offer.alternative,
  });
}

export async function confirmCustomerOrder(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.confirm')) return err({ code: 'forbidden' });
  const data = fields(input);
  const orderReference = readId(data.orderReference);
  const offerId = readId(data.offerId);
  const customerPrincipalId = readText(data.customerPrincipalId, 200);
  if (!orderReference || !offerId || !customerPrincipalId || !isQuantity(data.quantity, 1)) {
    return err({ code: 'invalid_input' });
  }

  const result = await repository.confirm(context, { orderReference, offerId, customerPrincipalId, quantity: data.quantity });
  if ('order' in result) return ok(result.order);
  if (result.code === 'insufficient_supply') return err({ code: 'conflict', details: { reason: result.code } });
  return err({ code: result.code });
}

export async function reportOrderCapacityConstraint(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.capacity.report')) return err({ code: 'forbidden' });
  const data = fields(input);
  const orderReference = readId(data.orderReference);
  const reason = readText(data.reason, 4000);
  const { proposedDeliveryDate } = data;
  if (!orderReference || !reason || (proposedDeliveryDate !== undefined && !isCalendarDate(proposedDeliveryDate))) {
    return err({ code: 'invalid_input' });
  }

  const result = await repository.reportCapacityConstraint(context, { orderReference, reason, proposedDeliveryDate });
  return result === 'recorded' ? ok(true as const) : err({ code: result });
}

export async function getOrderCapacityReview(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.capacity.review')) return err({ code: 'forbidden' });
  const orderReference = readId(fields(input).orderReference);
  if (!orderReference) return err({ code: 'invalid_input' });

  const review = await repository.readCapacityReview(context, orderReference);
  return review ? ok(review) : err({ code: 'not_found' });
}

export async function startOrderFulfillment(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.fulfillment.start')) return err({ code: 'forbidden' });
  const orderReference = readId(fields(input).orderReference);
  if (!orderReference) return err({ code: 'invalid_input' });

  return await repository.startFulfillment(context, orderReference)
    ? ok(true as const) : err({ code: 'not_found' });
}

export async function recordFailedDeliveryAttempt(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.delivery_failure.report')) return err({ code: 'forbidden' });
  const data = fields(input);
  const orderReference = readId(data.orderReference);
  const attemptReference = readId(data.attemptReference);
  const reason = readText(data.reason, 4000);
  const nextAction = readText(data.nextAction, 4000);
  if (!orderReference || !attemptReference || !reason || !nextAction) return err({ code: 'invalid_input' });

  const result = await repository.recordFailedAttempt(context, { orderReference, attemptReference, reason, nextAction });
  return result === 'recorded' ? ok(true as const) : err({ code: result });
}

export async function getFailedDeliveryAttempt(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.delivery_failure.review')) return err({ code: 'forbidden' });
  const attemptReference = readId(fields(input).attemptReference);
  if (!attemptReference) return err({ code: 'invalid_input' });

  const attempt = await repository.readFailedAttempt(context, attemptReference);
  return attempt ? ok(attempt) : err({ code: 'not_found' });
}

export async function requestCustomerOrderChange(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.change.request')) return err({ code: 'forbidden' });
  const data = fields(input);
  const orderReference = readId(data.orderReference);
  const requestReference = readId(data.requestReference);
  const { requestedQuantity, requestedDeliveryDate } = data;
  if (!orderReference || !requestReference
    || (requestedQuantity === undefined && requestedDeliveryDate === undefined)
    || (requestedQuantity !== undefined && !isQuantity(requestedQuantity, 1))
    || (requestedDeliveryDate !== undefined && !isCalendarDate(requestedDeliveryDate))) {
    return err({ code: 'invalid_input' });
  }

  const result = await repository.requestChange(context, { orderReference, requestReference, requestedQuantity, requestedDeliveryDate });
  return result === 'recorded'
    ? ok({ orderReference, requestReference, status: 'pending_review' as const })
    : err({ code: result });
}

export async function getCustomerOrderChangeForReview(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.change.review')) return err({ code: 'forbidden' });
  const requestReference = readId(fields(input).requestReference);
  if (!requestReference) return err({ code: 'invalid_input' });

  const request = await repository.readChangeForReview(context, requestReference);
  return request ? ok(request) : err({ code: 'not_found' });
}

export async function approveCustomerOrderChange(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.change.approve')) return err({ code: 'forbidden' });
  const requestReference = readId(fields(input).requestReference);
  if (!requestReference) return err({ code: 'invalid_input' });

  return await repository.approveChange(context, requestReference)
    ? ok(true as const) : err({ code: 'not_found' });
}

export async function applyApprovedCustomerOrderChange(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.change.apply')) return err({ code: 'forbidden' });
  const requestReference = readId(fields(input).requestReference);
  if (!requestReference) return err({ code: 'invalid_input' });

  const result = await repository.applyChange(context, requestReference);
  if (result === 'applied') return ok(true as const);
  if (result === 'insufficient_supply') return err({ code: 'conflict', details: { reason: result } });
  return err({ code: result });
}

export async function getAppliedCustomerOrderChange(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.read.fulfillment')) return err({ code: 'forbidden' });
  const requestReference = readId(fields(input).requestReference);
  if (!requestReference) return err({ code: 'invalid_input' });

  const change = await repository.readAppliedChange(context, requestReference);
  return change ? ok(change) : err({ code: 'not_found' });
}

export async function getConfirmedCustomerOrder(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.read.own')) return err({ code: 'forbidden' });
  const orderReference = readId(fields(input).orderReference);
  if (!orderReference) return err({ code: 'invalid_input' });

  const order = await repository.read(context, orderReference, 'customer');
  return order ? ok(order) : err({ code: 'not_found' });
}

export async function getOrderForFulfillment(context: ExecutionContext, input: unknown, repository: CustomerOrdersRepository) {
  if (!permitted(context, 'commerce.order.read.fulfillment')) return err({ code: 'forbidden' });
  const orderReference = readId(fields(input).orderReference);
  if (!orderReference) return err({ code: 'invalid_input' });

  const order = await repository.read(context, orderReference, 'fulfillment');
  if (!order) return err({ code: 'not_found' });
  const { product, quantity, deliveryDate, status } = order;
  return ok({ orderReference, product, quantity, deliveryDate, status });
}
