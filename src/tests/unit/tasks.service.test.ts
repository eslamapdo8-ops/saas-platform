/**
 * Unit tests for TasksService.
 *
 * Tests cover: create, findById, findAll, update, delete, assignTask.
 * Uses Drizzle ORM mock pattern matching the actual codebase.
 */

import { TasksService } from '../../modules/tasks/service';
import { db } from '../../config/database';
import { AppError } from '../../core/errors/AppError';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
jest.mock('../../config/database', () => ({
  db: {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    eq: jest.fn(),
    and: jest.fn(),
    limit: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    returning: jest.fn().mockResolvedValue([]),
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
  },
}));

jest.mock('../../modules/tasks/repository', () => ({
  TaskRepository: {
    create: jest.fn(),
    findById: jest.fn(),
    findAll: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
}));

const { TaskRepository } = jest.requireMock('../../modules/tasks/repository');

declare const jest: any;

// ---------------------------------------------------------------------------
// Helper factories
// ---------------------------------------------------------------------------
const mockTask = (overrides: Record<string, unknown> = {}) => ({
  id: 'task-1',
  title: 'Design landing page',
  description: 'Create wireframes and mockups',
  status: 'todo',
  priority: 'high',
  dueDate: null,
  assigneeId: 'user-1',
  tenantId: 'tenant-1',
  createdBy: 'user-1',
  createdAt: new Date(),
  updatedAt: new Date(),
  assignee: {
    id: 'user-1',
    firstName: 'Alice',
    lastName: 'Smith',
    email: 'alice@example.com',
    avatarUrl: null,
  },
  ...overrides,
});

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
describe('TasksService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // create
  // =========================================================================
  describe('create', () => {
    it('should create a task and return it with assignee info', async () => {
      TaskRepository.create.mockResolvedValueOnce({ id: 'task-1', tenantId: 'tenant-1' });
      TaskRepository.findById.mockResolvedValueOnce(mockTask());

      const result = await TasksService.create(
        { title: 'Design landing page', status: 'todo', priority: 'high' },
        'user-1',
        'tenant-1',
      );

      expect(result.title).toBe('Design landing page');
      expect(TaskRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Design landing page', tenantId: 'tenant-1', createdBy: 'user-1' }),
      );
    });

    it('should throw if assignee does not exist', async () => {
      // Mock the user lookup in the service (direct db.select)
      const chain = db.select().from().where().limit;
      chain.mockResolvedValueOnce([]);

      await expect(
        TasksService.create(
          { title: 'Test', status: 'todo', priority: 'low', assigneeId: 'nonexistent-user' },
          'user-1',
          'tenant-1',
        ),
      ).rejects.toThrow(/Assignee not found/i);
    });

    it('should throw if assignee belongs to a different tenant', async () => {
      const chain = db.select().from().where().limit;
      chain.mockResolvedValueOnce([{ id: 'user-2', tenantId: 'tenant-other' }]);

      await expect(
        TasksService.create(
          { title: 'Test', status: 'todo', priority: 'low', assigneeId: 'user-2' },
          'user-1',
          'tenant-1',
        ),
      ).rejects.toThrow(/same tenant/i);
    });
  });

  // =========================================================================
  // findById
  // =========================================================================
  describe('findById', () => {
    it('should return the task when found within the same tenant', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask());

      const result = await TasksService.findById('task-1', 'tenant-1');

      expect(result.id).toBe('task-1');
    });

    it('should throw if the task is not found', async () => {
      TaskRepository.findById.mockResolvedValueOnce(null);

      await expect(
        TasksService.findById('nonexistent', 'tenant-1'),
      ).rejects.toThrow(/not found/i);
    });

    it('should throw if the task belongs to a different tenant', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask({ tenantId: 'tenant-other' }));

      await expect(
        TasksService.findById('task-1', 'tenant-1'),
      ).rejects.toThrow(/not found/i);
    });
  });

  // =========================================================================
  // findAll
  // =========================================================================
  describe('findAll', () => {
    it('should return a paginated list of tasks', async () => {
      const paginatedResult = {
        data: [mockTask(), mockTask({ id: 'task-2', title: 'Set up CI' })],
        meta: { page: 1, limit: 20, total: 2, totalPages: 1, hasNextPage: false, hasPrevPage: false },
      };
      TaskRepository.findAll.mockResolvedValueOnce(paginatedResult);

      const result = await TasksService.findAll({ page: 1, limit: 20 }, 'tenant-1');

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
    });
  });

  // =========================================================================
  // update
  // =========================================================================
  describe('update', () => {
    it('should update task fields and return the updated task', async () => {
      TaskRepository.findById
        .mockResolvedValueOnce(mockTask())
        .mockResolvedValueOnce(mockTask({ title: 'Updated task', status: 'in_progress' }));
      TaskRepository.update.mockResolvedValueOnce({});

      const result = await TasksService.update(
        'task-1',
        { title: 'Updated task', status: 'in_progress' },
        'user-1',
        'tenant-1',
      );

      expect(result.title).toBe('Updated task');
      expect(result.status).toBe('in_progress');
    });

    it('should throw when updating a task from another tenant', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask({ tenantId: 'tenant-other' }));

      await expect(
        TasksService.update('task-1', { title: 'Hacked' }, 'user-1', 'tenant-1'),
      ).rejects.toThrow(/not found/i);
    });

    it('should throw if assignee belongs to different tenant during update', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask());

      const chain = db.select().from().where().limit;
      chain.mockResolvedValueOnce([{ id: 'user-2', tenantId: 'tenant-other' }]);

      await expect(
        TasksService.update('task-1', { assigneeId: 'user-2' }, 'user-1', 'tenant-1'),
      ).rejects.toThrow(/same tenant/i);
    });
  });

  // =========================================================================
  // delete
  // =========================================================================
  describe('delete', () => {
    it('should delete a task and return success message', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask());
      TaskRepository.delete.mockResolvedValueOnce(true);

      const result = await TasksService.delete('task-1', 'user-1', 'tenant-1');

      expect(result.message).toBe('Task deleted successfully.');
    });

    it('should throw when deleting a task from another tenant', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask({ tenantId: 'tenant-other' }));

      await expect(
        TasksService.delete('task-1', 'user-1', 'tenant-1'),
      ).rejects.toThrow(/not found/i);
    });

    it('should throw if TaskRepository.delete returns false', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask());
      TaskRepository.delete.mockResolvedValueOnce(false);

      await expect(
        TasksService.delete('task-1', 'user-1', 'tenant-1'),
      ).rejects.toThrow(/not found/i);
    });
  });

  // =========================================================================
  // assignTask
  // =========================================================================
  describe('assignTask', () => {
    it('should assign a task to a user within the same tenant', async () => {
      TaskRepository.findById
        .mockResolvedValueOnce(mockTask())
        .mockResolvedValueOnce(mockTask({ assigneeId: 'user-2' }));
      TaskRepository.update.mockResolvedValueOnce({});

      const chain = db.select().from().where().limit;
      chain.mockResolvedValueOnce([{ id: 'user-2', tenantId: 'tenant-1' }]);

      const result = await TasksService.assignTask('task-1', 'user-2', 'tenant-1');

      expect(result.assigneeId).toBe('user-2');
    });

    it('should throw if the task is not found', async () => {
      TaskRepository.findById.mockResolvedValueOnce(null);

      await expect(
        TasksService.assignTask('nonexistent', 'user-2', 'tenant-1'),
      ).rejects.toThrow(/not found/i);
    });

    it('should throw if assignee does not exist', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask());

      const chain = db.select().from().where().limit;
      chain.mockResolvedValueOnce([]);

      await expect(
        TasksService.assignTask('task-1', 'nonexistent', 'tenant-1'),
      ).rejects.toThrow(/Assignee not found/i);
    });

    it('should throw if assignee belongs to a different tenant', async () => {
      TaskRepository.findById.mockResolvedValueOnce(mockTask());

      const chain = db.select().from().where().limit;
      chain.mockResolvedValueOnce([{ id: 'user-2', tenantId: 'tenant-other' }]);

      await expect(
        TasksService.assignTask('task-1', 'user-2', 'tenant-1'),
      ).rejects.toThrow(/same tenant/i);
    });
  });

  // =========================================================================
  // Tenant isolation
  // =========================================================================
  describe('tenant isolation', () => {
    it('tasks from one tenant must not be visible to another tenant', async () => {
      TaskRepository.findById
        .mockResolvedValueOnce(mockTask({ tenantId: 'tenant-A' }))
        .mockResolvedValueOnce(mockTask({ tenantId: 'tenant-A' }));

      const resultA = await TasksService.findById('task-1', 'tenant-A');
      expect(resultA.tenantId).toBe('tenant-A');

      TaskRepository.findById.mockResolvedValueOnce(mockTask({ tenantId: 'tenant-A' }));

      await expect(
        TasksService.findById('task-1', 'tenant-B'),
      ).rejects.toThrow(/not found/i);
    });
  });
});
