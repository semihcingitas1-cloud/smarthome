import React from 'react';

import EditorSidebar from '../../layout/EditorSidebar';
import MessagesAdminNew from '../Admin/AdminMessage';

// Editörler de admin ile aynı destek sohbetlerini yanıtlar (sunucu: /admin/support/*)
const EditorMessage = () => <MessagesAdminNew Sidebar={EditorSidebar} />;

export default EditorMessage;
