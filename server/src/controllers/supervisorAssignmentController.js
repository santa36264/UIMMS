import { success } from '../utils/apiResponse.js';
import * as supervisorAssignmentService from '../services/supervisorAssignmentService.js';

/**
 * Supervisor assignment controller (thin). All logic lives in the service.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await supervisorAssignmentService.listAssignments(req.user, req.query);
    return success(res, { message: 'Supervisor assignments retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function get(req, res, next) {
  try {
    const assignment = await supervisorAssignmentService.getAssignment(req.params.id, req.user);
    return success(res, { message: 'Supervisor assignment retrieved', data: assignment });
  } catch (err) {
    return next(err);
  }
}

export async function listEligible(req, res, next) {
  try {
    const { items, meta, academicYear } = await supervisorAssignmentService.listEligibleSupervisors(
      req.user,
      req.query
    );
    return success(res, {
      message: 'Eligible academic supervisors retrieved',
      data: items,
      meta,
    });
  } catch (err) {
    return next(err);
  }
}

export async function workload(req, res, next) {
  try {
    const payload = await supervisorAssignmentService.getWorkload(req.user, req.query);
    return success(res, { message: 'Supervisor workload retrieved', data: payload.items, meta: {
      academicYear: payload.academicYear,
      count: payload.items.length,
    } });
  } catch (err) {
    return next(err);
  }
}

export async function propose(req, res, next) {
  try {
    const assignment = await supervisorAssignmentService.proposeAssignment(req.body, req.user, req);
    return success(res, { status: 201, message: 'Supervisor assignment proposed', data: assignment });
  } catch (err) {
    return next(err);
  }
}

export async function approve(req, res, next) {
  try {
    const assignment = await supervisorAssignmentService.approveAssignment(
      req.params.id,
      req.user,
      req
    );
    return success(res, { message: 'Supervisor assignment approved', data: assignment });
  } catch (err) {
    return next(err);
  }
}

export async function reject(req, res, next) {
  try {
    const assignment = await supervisorAssignmentService.rejectAssignment(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'Supervisor assignment rejected', data: assignment });
  } catch (err) {
    return next(err);
  }
}

export async function adjust(req, res, next) {
  try {
    const payload = await supervisorAssignmentService.adjustAssignment(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'Supervisor assignment adjusted', data: payload });
  } catch (err) {
    return next(err);
  }
}

export async function reassign(req, res, next) {
  try {
    const assignment = await supervisorAssignmentService.reassignAssignment(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { status: 201, message: 'Supervisor reassignment proposed', data: assignment });
  } catch (err) {
    return next(err);
  }
}

export async function mine(req, res, next) {
  try {
    const { items, meta } = await supervisorAssignmentService.getMyAssignments(req.user, req.query);
    return success(res, { message: 'My supervisor assignments retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function mySupervisor(req, res, next) {
  try {
    const assignment = await supervisorAssignmentService.getMyAcademicSupervisor(
      req.params.id,
      req.user
    );
    return success(res, {
      message: assignment ? 'Academic supervisor retrieved' : 'No active academic supervisor',
      data: assignment,
    });
  } catch (err) {
    return next(err);
  }
}

export default { list, get, listEligible, workload, propose, approve, reject, adjust, reassign, mine, mySupervisor };