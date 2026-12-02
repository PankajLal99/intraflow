"""
Test cases for workflow service.
Tests CRUD operations, validation, and tenant isolation.
"""
import pytest
from uuid import uuid4
from unittest.mock import AsyncMock, MagicMock

from src.services.workflow_service import WorkflowService
from src.database.models import Workflow, WorkflowStatus


@pytest.fixture
def mock_session():
    """Mock async database session."""
    session = AsyncMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    session.rollback = AsyncMock()
    session.delete = AsyncMock()
    return session


@pytest.fixture
def workflow_service():
    """Workflow service instance."""
    return WorkflowService()


@pytest.fixture
def sample_tenant_id():
    """Sample tenant UUID."""
    return uuid4()


@pytest.fixture
def sample_workflow_data():
    """Sample workflow data."""
    return {
        "name": "Test Workflow",
        "description": "Test workflow description",
        "definition": {
            "nodes": [
                {"id": "start", "type": "trigger", "data": {"label": "Start"}},
                {"id": "msg1", "type": "message", "data": {"message": "Hello!"}},
            ],
            "edges": [{"source": "start", "target": "msg1"}],
            "variables": {},
        },
    }


class TestWorkflowCreation:
    """Test workflow creation."""

    @pytest.mark.asyncio
    async def test_create_workflow_success(
        self, workflow_service, mock_session, sample_tenant_id, sample_workflow_data
    ):
        result = await workflow_service.create_workflow(
            session=mock_session,
            tenant_id=sample_tenant_id,
            **sample_workflow_data,
        )
        assert mock_session.add.called
        assert mock_session.commit.called
        assert result.name == sample_workflow_data["name"]
        assert result.status == WorkflowStatus.DRAFT

    @pytest.mark.asyncio
    async def test_create_workflow_with_empty_name(
        self, workflow_service, mock_session, sample_tenant_id, sample_workflow_data
    ):
        with pytest.raises(ValueError):
            await workflow_service.create_workflow(
                session=mock_session,
                tenant_id=sample_tenant_id,
                name="   ",
                description="Test",
                definition=sample_workflow_data["definition"],
            )

    @pytest.mark.asyncio
    async def test_create_workflow_with_invalid_definition(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        with pytest.raises(ValueError):
            await workflow_service.create_workflow(
                session=mock_session,
                tenant_id=sample_tenant_id,
                name="Bad Flow",
                definition={"nodes": [], "edges": []},
            )

    @pytest.mark.asyncio
    async def test_create_workflow_duplicate_name(
        self, workflow_service, mock_session, sample_tenant_id, sample_workflow_data
    ):
        # Multiple workflows with same name are allowed unless DB constraint rejects
        w1 = await workflow_service.create_workflow(
            session=mock_session, tenant_id=sample_tenant_id, **sample_workflow_data
        )
        w2 = await workflow_service.create_workflow(
            session=mock_session, tenant_id=sample_tenant_id, **sample_workflow_data
        )
        assert w1.name == w2.name


class TestWorkflowRetrieval:
    """Test workflow retrieval."""

    @pytest.mark.asyncio
    async def test_get_workflow_by_id_success(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        wf_id = uuid4()
        expected = MagicMock(spec=Workflow, id=wf_id, tenant_id=sample_tenant_id)
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = expected
        mock_session.execute = AsyncMock(return_value=mock_result)

        result = await workflow_service.get_workflow(mock_session, wf_id, sample_tenant_id)
        assert result is expected

    @pytest.mark.asyncio
    async def test_get_workflow_not_found(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = None
        mock_session.execute = AsyncMock(return_value=mock_result)

        result = await workflow_service.get_workflow(mock_session, uuid4(), sample_tenant_id)
        assert result is None

    @pytest.mark.asyncio
    async def test_get_workflow_wrong_tenant(self, workflow_service, mock_session):
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = None
        mock_session.execute = AsyncMock(return_value=mock_result)

        result = await workflow_service.get_workflow(mock_session, uuid4(), uuid4())
        assert result is None

    @pytest.mark.asyncio
    async def test_list_workflows_pagination(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        items = [MagicMock(spec=Workflow), MagicMock(spec=Workflow)]
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = items
        mock_session.execute = AsyncMock(return_value=mock_result)

        result = await workflow_service.list_workflows(
            mock_session, sample_tenant_id, limit=2, offset=0
        )
        assert len(result) == 2

    @pytest.mark.asyncio
    async def test_list_workflows_filter_by_status(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        active_wf = MagicMock(spec=Workflow, status=WorkflowStatus.ACTIVE)
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = [active_wf]
        mock_session.execute = AsyncMock(return_value=mock_result)

        result = await workflow_service.list_workflows(
            mock_session, sample_tenant_id, status=WorkflowStatus.ACTIVE
        )
        assert result == [active_wf]


class TestWorkflowUpdate:
    """Test workflow updates."""

    @pytest.mark.asyncio
    async def test_update_workflow_success(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        wf_id = uuid4()
        wf = MagicMock(spec=Workflow, id=wf_id, tenant_id=sample_tenant_id, version=1)
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = wf
        mock_session.execute = AsyncMock(return_value=mock_result)

        updated = await workflow_service.update_workflow(
            mock_session, wf_id, sample_tenant_id, name="Renamed"
        )
        assert updated.name == "Renamed"
        assert mock_session.commit.called

    @pytest.mark.asyncio
    async def test_update_workflow_version_increment(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        wf_id = uuid4()
        wf = MagicMock(spec=Workflow, id=wf_id, tenant_id=sample_tenant_id, version=1)
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = wf
        mock_session.execute = AsyncMock(return_value=mock_result)

        updated = await workflow_service.update_workflow(
            mock_session,
            wf_id,
            sample_tenant_id,
            definition={"nodes": [{"id": "s", "type": "trigger"}], "edges": []},
        )
        assert updated.version == 2

    @pytest.mark.asyncio
    async def test_update_workflow_status_change(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        wf_id = uuid4()
        wf = MagicMock(
            spec=Workflow, id=wf_id, tenant_id=sample_tenant_id, status=WorkflowStatus.DRAFT
        )
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = wf
        mock_session.execute = AsyncMock(return_value=mock_result)

        updated = await workflow_service.update_workflow(
            mock_session, wf_id, sample_tenant_id, status=WorkflowStatus.ACTIVE
        )
        assert updated.status == WorkflowStatus.ACTIVE


class TestWorkflowDeletion:
    """Test workflow deletion."""

    @pytest.mark.asyncio
    async def test_delete_workflow_success(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        wf_id = uuid4()
        wf = MagicMock(spec=Workflow, id=wf_id, tenant_id=sample_tenant_id)
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = wf
        mock_session.execute = AsyncMock(return_value=mock_result)

        deleted = await workflow_service.delete_workflow(mock_session, wf_id, sample_tenant_id)
        assert deleted is True
        assert mock_session.delete.called
        assert mock_session.commit.called

    @pytest.mark.asyncio
    async def test_delete_workflow_not_found(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = None
        mock_session.execute = AsyncMock(return_value=mock_result)

        deleted = await workflow_service.delete_workflow(mock_session, uuid4(), sample_tenant_id)
        assert deleted is False


class TestWorkflowExecution:
    """Test workflow execution tracking."""

    @pytest.mark.asyncio
    async def test_create_execution_record(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        wf_id = uuid4()
        execution = await workflow_service.create_execution(
            session=mock_session,
            workflow_id=wf_id,
            tenant_id=sample_tenant_id,
            context={"message": "hi"},
        )
        assert mock_session.add.called
        assert mock_session.commit.called
        assert execution.workflow_id == wf_id
        assert execution.status == "running"


class TestWorkflowValidation:
    """Test workflow definition validation."""

    def test_validate_workflow_definition_valid(self, workflow_service):
        workflow_service.validate_definition({
            "nodes": [
                {"id": "1", "type": "trigger"},
                {"id": "2", "type": "message"},
            ],
            "edges": [{"source": "1", "target": "2"}],
        })

    def test_validate_workflow_definition_missing_nodes(self, workflow_service):
        with pytest.raises(ValueError):
            workflow_service.validate_definition({"nodes": [], "edges": []})

    def test_validate_workflow_definition_invalid_edges(self, workflow_service):
        with pytest.raises(ValueError):
            workflow_service.validate_definition({
                "nodes": [{"id": "1", "type": "trigger"}],
                "edges": [{"source": "1", "target": "missing"}],
            })

    def test_validate_workflow_definition_circular_reference(self, workflow_service):
        with pytest.raises(ValueError):
            workflow_service.validate_definition({
                "nodes": [
                    {"id": "1", "type": "trigger"},
                    {"id": "2", "type": "message"},
                ],
                "edges": [
                    {"source": "1", "target": "2"},
                    {"source": "2", "target": "1"},
                ],
            })


class TestTenantIsolation:
    """Test tenant isolation in workflow queries."""

    @pytest.mark.asyncio
    async def test_tenant_cannot_access_other_tenant_workflows(
        self, workflow_service, mock_session
    ):
        mock_result = MagicMock()
        mock_result.scalar_one_or_none.return_value = None
        mock_session.execute = AsyncMock(return_value=mock_result)

        result = await workflow_service.get_workflow(mock_session, uuid4(), uuid4())
        assert result is None

    @pytest.mark.asyncio
    async def test_list_workflows_only_returns_tenant_workflows(
        self, workflow_service, mock_session, sample_tenant_id
    ):
        wf = MagicMock(spec=Workflow, tenant_id=sample_tenant_id)
        mock_result = MagicMock()
        mock_result.scalars.return_value.all.return_value = [wf]
        mock_session.execute = AsyncMock(return_value=mock_result)

        result = await workflow_service.list_workflows(mock_session, sample_tenant_id)
        assert all(w.tenant_id == sample_tenant_id for w in result)
